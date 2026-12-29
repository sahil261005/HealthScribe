import hashlib
import logging
import secrets
from datetime import date, datetime, timedelta

import requests
from django.contrib.auth.models import User
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle, UserRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .ai_service import call_ai_service, call_in_background
from .medicines import (check_allergy, find_allergy, find_changes, find_clashes, find_ingredients, find_not_checked,
                        get_current, get_medicine_history, get_problem, means_no_allergy, prepare_allergies,
                        split_ingredients)
from .models import HealthEntity, Interaction, MedicalRecord, ShareableLink, UserProfile
from .sample_patient import ALLERGIES, NAME, get_sample_records
from .serializers import LoginSerializer, UserProfileSerializer, UserRegistrationSerializer

logger = logging.getLogger("api")

# the AI service picks one of these, anything else is ignored
DOCUMENT_TYPES = ["Prescription", "Lab Report", "Consultation Recording", "Discharge Summary", "Scan Report",
                  "Vaccination Record"]

# how many sample patients we keep. the database is small on the free plan
MAX_SAMPLES = 30

# every view needs a login (set in settings.py), except the ones with AllowAny


# ---------- login and profile ----------

class LoginThrottle(SimpleRateThrottle):
    # stops people from guessing passwords. counted per account and not per ip, because
    # on render the ip comes from a header that an attacker can change
    scope = "login"

    def get_cache_key(self, request, view):
        username = str(request.data.get("username", "")).strip().lower()
        ident = hashlib.sha256(username.encode()).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": ident}


class RegisterThrottle(AnonRateThrottle):
    scope = "register"


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [LoginThrottle]


class RefreshView(TokenRefreshView):
    def post(self, request):
        try:
            return super().post(request)
        except User.DoesNotExist:
            # the token is fine but the user is gone, happens with old sample patients
            return Response({"error": "Please log in again."}, status=status.HTTP_401_UNAUTHORIZED)


def login_answer(user):
    # what the website needs to log somebody in without asking for the password again
    refresh = RefreshToken.for_user(user)
    return {
        "user": UserProfileSerializer(get_profile(user)).data,
        "tokens": {"access": str(refresh.access_token), "refresh": str(refresh)}
    }


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [RegisterThrottle]

    def post(self, request):
        serializer = UserRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(login_answer(serializer.save()), status=status.HTTP_201_CREATED)


class SampleThrottle(AnonRateThrottle):
    scope = "sample"

    def get_cache_key(self, request, view):
        # AnonRateThrottle doesn't count logged in people, but they can open a sample patient too
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class SamplePatientView(APIView):
    # "Try it with a sample patient" on the landing page. every visitor gets their own copy,
    # so they can change everything and nobody else sees it
    permission_classes = [AllowAny]
    throttle_classes = [SampleThrottle]

    def post(self, request):
        delete_old_samples()
        with transaction.atomic():  # never leave half a patient behind
            # no password, so nobody can log in to it later
            user = User.objects.create_user(username=f"sample-{secrets.token_hex(6)}", first_name=NAME)
            UserProfile.objects.create(user=user, known_allergies=ALLERGIES, is_sample=True)
            create_records(user, get_sample_records())
        records = MedicalRecord.objects.filter(user=user).prefetch_related('entities__related_symptom')
        call_in_background("/embed_record", [build_embed_payload(record) for record in records])
        return Response(login_answer(user), status=status.HTTP_201_CREATED)


def delete_old_samples():
    # keeps the newest ones and leaves space for one more. is_sample is never set for a real user
    old = UserProfile.objects.filter(is_sample=True).select_related("user").order_by("-id")[MAX_SAMPLES - 1:]
    for profile in old:
        record_ids = MedicalRecord.objects.filter(user=profile.user).values_list("id", flat=True)
        call_in_background("/delete_record", [{"record_id": record_id} for record_id in record_ids])
        profile.user.delete()


class ProfileView(APIView):
    def get(self, request):
        return Response(UserProfileSerializer(get_profile(request.user)).data)

    def patch(self, request):
        # lets the user fix the allergy list, for example when the AI misread one
        allergies = request.data.get('known_allergies')
        if not isinstance(allergies, list):
            return Response({"error": "known_allergies has to be a list."}, status=status.HTTP_400_BAD_REQUEST)
        profile = get_profile(request.user)
        save_allergies(profile, clean_list(allergies))
        return Response(UserProfileSerializer(profile).data)


def get_profile(user):
    profile, _ = UserProfile.objects.get_or_create(user=user)
    return profile


def get_allergies(user):
    return [a.strip() for a in get_profile(user).known_allergies.split(',') if a.strip()]


def save_allergies(profile, names):
    cleaned = []
    for name in names:
        # a comma inside a name would break our comma separated list
        name = name.replace(',', ' ').strip()
        # "NKDA" or "nil" on a prescription is not an allergy
        if name and not means_no_allergy(name) and name.lower() not in [c.lower() for c in cleaned]:
            cleaned.append(name)
    profile.known_allergies = ','.join(cleaned)
    profile.save()


# ---------- records ----------

def clean_text(value, max_length=255):
    # the AI sometimes sends null instead of "", and most columns only have room for 255 letters
    return "" if value is None else str(value).strip()[:max_length]


def clean_list(values):
    if not isinstance(values, list):
        return []
    return [clean_text(value) for value in values if clean_text(value)]


def rows_with_name(rows):
    # medicines and lab results are lists of dicts, skip the empty rows
    return [row for row in rows or [] if isinstance(row, dict) and clean_text(row.get('name'))]


def parse_visit_date(value):
    try:
        parsed = parse_date(clean_text(value))
    except ValueError:
        return None
    # a date in the future was misread. one extra day because the server runs on UTC,
    # and in india it can already be tomorrow
    if parsed and parsed > date.today() + timedelta(days=1):
        return None
    return parsed


def find_related_symptom(reason, symptoms):
    # the reason is often written a bit differently than the symptom ("for fever" and "Fever")
    reason = reason.lower()
    for symptom in symptoms:
        name = symptom.name.lower()
        if len(reason) >= 3 and len(name) >= 3 and (name in reason or reason in name):
            return symptom
    return None


def create_record(user, data):
    return create_records(user, [data])[0]


@transaction.atomic  # if something fails halfway, nothing is saved
def create_records(user, visits):
    # bulk_create saves many rows with one query. every query has to travel to the database and back,
    # and the sample patient has more than 100 rows
    records = MedicalRecord.objects.bulk_create([build_record(user, data) for data in visits])
    symptoms = HealthEntity.objects.bulk_create([
        HealthEntity(record=record, type='SYMPTOM', name=name)
        for record, data in zip(records, visits) for name in clean_list(data.get('symptoms'))])

    # the same medicine is often in more than one visit, so look every name up only once
    names = {clean_text(med['name']) for data in visits for med in rows_with_name(data.get('medicines'))}
    ingredients = {name: " + ".join(find_ingredients(name)) for name in names}

    entities = []
    for record, data in zip(records, visits):
        entities += build_entities(record, data, [s for s in symptoms if s.record_id == record.id], ingredients)
    HealthEntity.objects.bulk_create(entities)

    allergies = [entity.name for entity in entities if entity.type == 'ALLERGY']
    if allergies:
        save_allergies(get_profile(user), get_allergies(user) + allergies)
    return records


def build_record(user, data):
    category = 'Consultation' if clean_list(data.get('symptoms')) else 'General Checkup'
    if data.get('document_type') in DOCUMENT_TYPES:
        category = data['document_type']
    return MedicalRecord(
        user=user,
        category=category,
        doctor_name=clean_text(data.get('doctor_name')),
        visit_date=parse_visit_date(data.get('visit_date')),
        summary=clean_text(data.get('summary'), 2000),
        transcript=clean_text(data.get('transcript'), 100000)
    )


def build_entities(record, data, symptoms, ingredients):
    # everything in a visit except the symptoms. they are saved first, because a medicine points to one
    entities = []

    def add(kind, name, value="", **extra):
        entities.append(HealthEntity(
            record=record, type=kind, name=clean_text(name), value=clean_text(value), **extra))

    for med in rows_with_name(data.get('medicines')):
        reason = clean_text(med.get('reason'))
        add('MEDICINE', med['name'], med.get('dosage'), reason=reason,
            related_symptom=find_related_symptom(reason, symptoms),
            ingredients=ingredients[clean_text(med['name'])])

    vitals = data.get('vitals')
    if isinstance(vitals, dict):
        for name, value in vitals.items():
            if clean_text(value):
                add('VITAL', name, value)

    for lab in rows_with_name(data.get('lab_results')):
        add('LAB', lab['name'], lab.get('value'),
            ref_range=clean_text(lab.get('ref_range'), 100), flag=clean_text(lab.get('flag'), 20))

    for name in clean_list(data.get('allergies')):
        if not means_no_allergy(name):
            add('ALLERGY', name)
    return entities


def serialize_record(record, allergies=()):
    # allergies = the answer of prepare_allergies()
    by_type = {'SYMPTOM': [], 'MEDICINE': [], 'VITAL': [], 'ALLERGY': [], 'LAB': []}
    for entity in record.entities.all():
        by_type[entity.type].append(entity)

    medicines = []
    for med in by_type['MEDICINE']:
        ingredients = split_ingredients(med.ingredients)
        reason = med.related_symptom.name if med.related_symptom else med.reason
        medicines.append({
            "name": med.name,
            "dosage": med.value,
            "reason": reason,
            # so "High BP" and "Hypertension" are in the same row on the time line
            "problem": get_problem(reason),
            "ingredients": ingredients,
            "allergy": find_allergy(med.name, ingredients, allergies)
        })

    return {
        "id": record.id,
        # no timezone on purpose, so the browser shows the same day that is on the prescription
        "date": datetime.combine(record.visit_date, datetime.min.time()) if record.visit_date else record.upload_date,
        "upload_date": record.upload_date,
        "visit_date": record.visit_date,
        "category": record.category,
        "doctor_name": record.doctor_name,
        "symptoms": [s.name for s in by_type['SYMPTOM']],
        "medicines": medicines,
        "vitals": [{"name": v.name, "value": v.value} for v in by_type['VITAL']],
        "allergies": [a.name for a in by_type['ALLERGY']],
        "lab_results": [{"name": lab.name, "value": lab.value, "ref_range": lab.ref_range, "flag": lab.flag}
                        for lab in by_type['LAB']],
        "summary": record.summary,
        # the transcript itself is private and this is also used for the share page
        "has_transcript": bool(record.transcript),
    }


def serialize_all_records(user):
    allergies = prepare_allergies(get_allergies(user))
    records = MedicalRecord.objects.filter(user=user).order_by('upload_date', 'id')
    # prefetch = load all entities with one query and not one query per record
    records = records.prefetch_related('entities__related_symptom')
    return [serialize_record(record, allergies) for record in records]


def build_embed_payload(record):
    # what the chatbot has to know about this record
    data = serialize_record(record)
    return {
        "record_id": record.id,
        "user_id": record.user_id,
        "category": record.category,
        "doctor_name": record.doctor_name,
        "upload_date": record.day().strftime("%B %d, %Y"),
        "date": record.day().isoformat(),  # the same day like 2026-03-31, so the chatbot can sort and filter by it
        "symptoms": data["symptoms"],
        "medicines": [{"name": m["name"], "dosage": m["dosage"], "reason": m["reason"]} for m in data["medicines"]],
        "vitals": {v["name"]: v["value"] for v in data["vitals"]},
        "allergies": data["allergies"],
        "lab_results": data["lab_results"],
        "summary": record.summary
    }


class SaveRecordView(APIView):
    def get(self, request):
        return Response(serialize_all_records(request.user))

    def post(self, request):
        data = request.data.get('verified_data')
        if not isinstance(data, dict):
            return Response({"error": "missing_data", "message": "'verified_data' field is required."},
                            status=status.HTTP_400_BAD_REQUEST)

        record = create_record(request.user, data)
        # put it in the vector database so the chatbot can find it
        call_in_background("/embed_record", [build_embed_payload(record)])

        safety = build_safety_answer(request.user)
        new_medicines = [med for med in safety["medicines"] if med["record_id"] == record.id]
        return Response({
            "message": "Data saved successfully",
            "warnings": build_warnings(safety, new_medicines),
            "not_checked": [med["name"] for med in new_medicines if med["name"] in safety["not_checked"]]
        }, status=status.HTTP_201_CREATED)

    def delete(self, request):
        record_id = request.query_params.get('id', '')
        if not record_id.isdigit():
            return Response({"error": "Record ID is required."}, status=status.HTTP_400_BAD_REQUEST)
        # user=request.user makes sure nobody can delete the records of someone else
        get_object_or_404(MedicalRecord, id=record_id, user=request.user).delete()
        call_in_background("/delete_record", [{"record_id": int(record_id)}])
        return Response({"message": "Record deleted successfully."})


class ChatDataView(APIView):
    # everything the chatbot may know about the patient. the AI service calls this with the login
    # token of the user, so a user can only ever chat about their own records
    def get(self, request):
        records = MedicalRecord.objects.filter(user=request.user).prefetch_related('entities__related_symptom')
        records = sorted(records, key=lambda record: record.day(), reverse=True)  # newest first
        return Response({
            "known_allergies": get_allergies(request.user),
            "records": [build_embed_payload(record) for record in records],
            **build_safety_answer(request.user)
        })


class TranscriptView(APIView):
    # the transcript can be long, so it's only loaded when the user opens it
    def get(self, request, record_id):
        record = get_object_or_404(MedicalRecord, id=record_id, user=request.user)
        return Response({"transcript": record.transcript})


# ---------- medicine safety ----------

def build_safety_answer(user):
    # everything we know about the medicines. the dashboard and the doctor's summary both show it
    history = get_medicine_history(user)
    current = get_current(history)
    clashes, duplicates = find_clashes(current)
    allergies = prepare_allergies(get_allergies(user))
    return {
        "medicines": [{
            "id": med.id,
            "name": med.name,
            "dosage": med.value,
            "reason": med.reason,
            "ingredients": split_ingredients(med.ingredients),
            "doctor_name": med.record.doctor_name,
            "date": med.record.day(),
            "record_id": med.record_id,
            "status": med.status,
            "until": med.until,
            "allergy": find_allergy(med.name, split_ingredients(med.ingredients), allergies)
        } for med in history],
        "clashes": clashes,
        "duplicates": duplicates,
        "changes": find_changes(history),
        "not_checked": find_not_checked(current)
    }


def build_warnings(safety, new_medicines):
    # right after saving we only warn about the new medicines, the dashboard shows the rest
    new_names = [med["name"] for med in new_medicines]
    warnings = []
    for med in new_medicines:
        if med["allergy"]:
            warnings.append(f"You are allergic to {med['allergy']}, and {med['name']} may cause a reaction.")
    for clash in safety["clashes"]:
        first, second = clash["medicines"]
        if clash["level"] == "Major" and (first in new_names or second in new_names):
            warnings.append(f"{first} and {second} can be dangerous together. Ask your doctor before you take both.")
    for duplicate in safety["duplicates"]:
        if any(name in new_names for name in duplicate["medicines"]):
            names = " and ".join(duplicate["medicines"])
            warnings.append(f"You could take too much {duplicate['ingredient']}, it is in {names}.")
    return warnings


class SafetyView(APIView):
    def get(self, request):
        return Response(build_safety_answer(request.user))


class StillTakingView(APIView):
    # the user's answer to "Still taking this?"
    def post(self, request, medicine_id):
        med = get_object_or_404(HealthEntity, id=medicine_id, type='MEDICINE', record__user=request.user)
        taking = request.data.get('taking') is True
        med.confirmed_on = date.today() if taking else None
        med.stopped_on = None if taking else date.today()
        med.save()
        return Response(build_safety_answer(request.user))


class MedicineLookupView(APIView):
    # shows what is inside a medicine while the user still checks the form
    def get(self, request):
        name = clean_text(request.query_params.get('name'))
        ingredients = find_ingredients(name)
        allergy = find_allergy(name, ingredients, prepare_allergies(get_allergies(request.user)))
        return Response({"ingredients": ingredients, "allergy": allergy})


class AllergyCheckView(APIView):
    # "Did you mean Penicillin?" - an allergy with a typo would never give a warning
    def get(self, request):
        known, suggestion = check_allergy(clean_text(request.query_params.get('name')))
        return Response({"known": known, "suggestion": suggestion})


class ExplainThrottle(UserRateThrottle):
    scope = "explain"


class ExplainInteractionView(APIView):
    # what can happen when two ingredients are taken together, in one simple sentence
    throttle_classes = [ExplainThrottle]  # it can cost an AI call

    def get(self, request, interaction_id):
        pair = get_object_or_404(Interaction, id=interaction_id)
        if not pair.explanation:
            try:
                answer = call_ai_service("/explain_interaction", {
                    "drug_a": pair.drug_a, "drug_b": pair.drug_b, "level": pair.level
                }, timeout=30)
            except requests.exceptions.RequestException as e:
                logger.warning("no explanation for %s: %s", pair, e)
                return Response({"error": "The explanation is not available right now. Please ask your doctor."},
                                status=status.HTTP_503_SERVICE_UNAVAILABLE)
            pair.explanation = answer["explanation"]
            pair.save()
        return Response({"explanation": pair.explanation})


# ---------- sharing ----------

class GenerateShareLinkView(APIView):
    def post(self, request):
        link = ShareableLink.objects.filter(user=request.user).first()
        # an expired link gets a new token
        if link and link.is_expired():
            link.delete()
            link = None
        if not link:
            link = ShareableLink.objects.create(user=request.user)
        return Response({"token": str(link.token), "expires_at": link.expires_at()})

    def delete(self, request):
        # the old link stops working straight away
        ShareableLink.objects.filter(user=request.user).delete()
        return Response({"message": "Share link disabled."})


class SharedReportView(APIView):
    # what the doctor sees after opening the link, without a login
    permission_classes = [AllowAny]

    def get(self, request, token):
        link = ShareableLink.objects.filter(token=token).first()
        if not link or link.is_expired():
            return Response({"error": "This link has expired. Ask for a new one."}, status=status.HTTP_404_NOT_FOUND)
        return Response({
            "patient_name": link.user.first_name or link.user.username,
            "known_allergies": get_allergies(link.user),
            "safety": build_safety_answer(link.user),
            "records": serialize_all_records(link.user)
        })
