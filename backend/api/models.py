import uuid
from datetime import timedelta

from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone

# share links stop working after this many days
SHARE_LINK_DAYS = 7


class UserProfile(models.Model):
    # extra info about django's built-in User
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    # comma separated, like "Penicillin,Latex"
    known_allergies = models.TextField(blank=True, default="")
    # made up patient for visitors who only want to try the app
    is_sample = models.BooleanField(default=False, db_default=False)

    def __str__(self):
        return self.user.username


class MedicalRecord(models.Model):
    # one document: a prescription, a lab report, a voice note...
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    upload_date = models.DateTimeField(auto_now_add=True)
    # date written on the document (upload_date is just when it was uploaded)
    visit_date = models.DateField(null=True, blank=True)
    category = models.CharField(max_length=100, blank=True)
    doctor_name = models.CharField(max_length=255, blank=True)
    # short description of the document, written by the AI
    summary = models.TextField(blank=True, default="", db_default="")
    # what was said, only for audio and video uploads
    transcript = models.TextField(blank=True, default="", db_default="")

    def __str__(self):
        return f"{self.user.username} - {self.day()}"

    def day(self):
        # the date we show and calculate with
        return self.visit_date or self.upload_date.date()


class HealthEntity(models.Model):
    # one thing written in a record
    ENTITY_TYPES = [
        ('MEDICINE', 'Medicine'),
        ('SYMPTOM', 'Symptom'),
        ('ALLERGY', 'Allergy'),
        ('VITAL', 'Vital'),
        ('LAB', 'Lab result'),
    ]

    record = models.ForeignKey(MedicalRecord, related_name='entities', on_delete=models.CASCADE)
    type = models.CharField(max_length=20, choices=ENTITY_TYPES)
    name = models.CharField(max_length=255)
    # dosage of a medicine, or the reading of a vital / lab result
    value = models.CharField(max_length=255, blank=True)

    # only for medicines: why it was given, and which symptom of the same record that is
    reason = models.CharField(max_length=255, blank=True, default="")
    related_symptom = models.ForeignKey('self', null=True, blank=True, on_delete=models.SET_NULL)
    # what is inside, like "aceclofenac + paracetamol". empty if we don't know the medicine
    ingredients = models.TextField(blank=True, default="", db_default="")
    # the user's answer to "Still taking this?"
    confirmed_on = models.DateField(null=True, blank=True)
    stopped_on = models.DateField(null=True, blank=True)

    # only for lab results: the normal range on the report, and High / Low / Abnormal
    ref_range = models.CharField(max_length=100, blank=True, default="", db_default="")
    flag = models.CharField(max_length=20, blank=True, default="", db_default="")

    def __str__(self):
        return f"{self.type}: {self.name}"


class Medicine(models.Model):
    # medicines sold in India and what is inside them.
    # filled by "python manage.py load_medicines", not by users
    name = models.CharField(max_length=255, unique=True)  # cleaned, like "zerodol p"
    ingredients = models.TextField()  # like "aceclofenac + paracetamol"

    def __str__(self):
        return f"{self.name}: {self.ingredients}"


class Interaction(models.Model):
    # two ingredients that clash, from the DDInter database (also filled by load_medicines).
    # drug_a is always the one that comes first in the alphabet, so every pair is saved only once
    drug_a = models.CharField(max_length=150)
    drug_b = models.CharField(max_length=150)
    level = models.CharField(max_length=10)  # Major or Moderate
    # DDInter only has the level. the AI writes one simple sentence when somebody asks
    # for it, and we save it here so we never have to ask twice
    explanation = models.TextField(blank=True, default="")

    class Meta:
        constraints = [models.UniqueConstraint(fields=['drug_a', 'drug_b'], name='unique_drug_pair')]

    def __str__(self):
        return f"{self.drug_a} + {self.drug_b}: {self.level}"


class ShareableLink(models.Model):
    # secret link to show your records to a doctor
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='shareable_link')
    token = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def expires_at(self):
        return self.created_at + timedelta(days=SHARE_LINK_DAYS)

    def is_expired(self):
        return timezone.now() > self.expires_at()

    def __str__(self):
        return f"Share link for {self.user.username}"
