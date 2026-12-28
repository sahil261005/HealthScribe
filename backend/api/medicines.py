# everything about medicines: what is inside them, which ones the patient takes now,
# and which ones are a problem (allergy, clash, or the same ingredient twice).
# no AI in here, only our own tables and simple rules

import re
from datetime import date, timedelta
from difflib import get_close_matches

from django.db.models import F

from .models import HealthEntity, Interaction, Medicine

# words that are not part of the name ("Tab. Dolo 650mg" is the same as "Dolo 650")
FORM_WORDS = ["tablet", "tablets", "tab", "capsule", "capsules", "cap", "syrup", "syp", "suspension", "injection",
              "inj", "cream", "gel", "ointment", "lotion", "drops", "drop", "spray", "solution", "mg", "mcg", "ml",
              "gm", "g", "strip", "of"]
# these are not swallowed, so they can't really clash with other medicines
SKIN_WORDS = ["cream", "gel", "ointment", "lotion", "shampoo", "soap"]

# allergic to one of them = careful with the whole family.
# most families share a part of the name: amoxicillin, ampicillin and cloxacillin all end with "cillin"
FAMILIES = {
    "penicillin": r"cillin\b",
    "cephalosporin": r"\bcef|\bcephal",
    "macrolide": r"thromycin\b|\bmacrolide",
    "quinolone": r"floxacin\b|quinolone",
    # not just "sulf", ferrous sulfate is a harmless iron tablet
    "sulfa": r"\bsulfa(\b|meth|di|do|sal|cet)",
    "nsaid": r"\bnsaid|pain ?killer|aspirin|profen\b|fenac\b|coxib\b|oxicam\b|naproxen|ketorolac|mefenamic|nimesulide"
             r"|indomethacin|etodolac",
}

# people are allergic to these, but there is also a medicine with this name ("Cat" is an antibiotic).
# we don't look them up, or a cat allergy would warn about antibiotics
NOT_MEDICINES = ["milk", "cat", "crab", "corn", "lemon", "smoke", "gelatin"]

# "no penicillin allergy", "nil", "NKDA" (no known drug allergies) are not allergies
NO_ALLERGY = re.compile(r"^(no|nil|none|not|nka|nkda|na|n/a|denies)\b", re.IGNORECASE)
# but "no known allergies except penicillin" is one
ALLERGY_EXCEPTION = re.compile(r"\b(except|but|other than|apart from)\b", re.IGNORECASE)

# a prescription without a length ("1-0-1") counts as current for this long, then we ask the patient
ASK_AFTER_DAYS = 90
# and after a year without an answer or a new prescription we stop asking
FORGET_AFTER_DAYS = 365

# the patient takes these now. "ask" counts too, a warning too many is better than missing one
TAKEN_NOW = ["active", "ask"]

# the same problem in other words. only the common ones, everything else has to match exactly
SAME_PROBLEM = [
    ["high blood pressure", "hypertension", "htn", "high bp", "raised blood pressure"],
    ["diabetes", "type 2 diabetes", "diabetes mellitus", "high blood sugar", "dm", "t2dm"],
    ["acidity", "acid reflux", "gerd", "heartburn", "gastritis"],
    ["sore throat", "throat infection", "pharyngitis", "throat pain"],
]


# ---------- what is inside a medicine ----------

def clean_name(name):
    # "Tab. Zerodol-P 500mg" -> "zerodol p 500"
    if not re.search("[a-z]", name.lower()):
        return name.strip()  # hindi script for example, the rules below only work for english letters
    text = re.sub(r"^\s*[tc]\.\s*", "", name.lower())  # doctors write "T. Dolo" for tablet
    text = re.sub(r"[^a-z0-9.]+", " ", text)
    text = re.sub(r"([a-z])(\d)", r"\1 \2", text)  # "dolo650" -> "dolo 650"
    text = re.sub(r"(\d)([a-z])", r"\1 \2", text)  # "500mg" -> "500 mg"
    words = [word.strip(".") for word in text.split()]
    return " ".join(word for word in words if word and word not in FORM_WORDS)


def split_ingredients(text):
    return [name for name in text.split(" + ") if name]


def find_ingredients(name):
    # doctors often write what is inside in brackets: "Ativan (Lorazepam)"
    brackets = " + ".join(re.findall(r"\(([^()]+)\)", name))
    if not brackets:
        return look_up(name)
    found = look_up(name) or look_up(re.sub(r"\([^()]*\)", " ", name))
    return found + [i for i in read_brackets(brackets) if i not in found]


def read_brackets(text):
    # "Amoxicillin + Clavulanic acid" -> both. only real ingredients count, because "(after food)"
    # is not one. if we don't know one of them we return nothing, half an answer looks like a full one
    ingredients = []
    for part in re.split(r"[+/,&]|\band\b", text, flags=re.IGNORECASE):
        found = look_up(part)
        if len(found) != 1 or not clean_name(part).startswith(found[0]):
            return []
        ingredients += found
    return ingredients


def look_up(name):
    # looks the medicine up in our table. returns [] if we don't know it.
    # guessing is worse than not knowing, a wrong ingredient could hide a real danger
    words = clean_name(name).split()
    while words:
        text = " ".join(words)
        exact = Medicine.objects.filter(name=text).first()
        if exact:
            return split_ingredients(exact.ingredients)

        # "augmentin 625" is in the table as "augmentin 625 duo". if more than one medicine starts
        # like this, only keep the ingredients that (almost) all of them have
        similar = Medicine.objects.filter(name__startswith=text + " ").values_list("ingredients", flat=True)
        similar = [split_ingredients(ingredients) for ingredients in similar[:200]]
        if similar:
            common = [i for i in similar[0] if sum(i in other for other in similar) >= 0.9 * len(similar)]
            if common:
                return common

        # try again without the strength: "dolo 700" -> "dolo". any other word can mean
        # a different medicine ("telma h" has one more ingredient than "telma")
        if not words[-1].replace(".", "").isdigit():
            return []
        words.pop()
    return []


# ---------- allergies ----------

def means_no_allergy(text):
    return bool(NO_ALLERGY.match(text.strip())) and not ALLERGY_EXCEPTION.search(text)


def get_family(text):
    text = text.lower().replace("sulph", "sulf")
    for family, pattern in FAMILIES.items():
        if re.search(pattern, text):
            return family
    return None


def prepare_allergies(allergies):
    # an allergy can be an ingredient, a family, or a brand like "Brufen", so we add what is inside
    # the brand. done once for the whole list, because every lookup asks the database
    return [(allergy, " ".join([allergy.lower()] + find_allergy_ingredients(allergy)))
            for allergy in allergies if not means_no_allergy(allergy)]


def find_allergy_ingredients(allergy):
    if allergy.lower().strip() in NOT_MEDICINES:
        return []
    return find_ingredients(allergy)


def check_allergy(allergy):
    # can we compare this allergy with medicines? if not, maybe it's only spelled wrong.
    # returns (True or False, the word they probably meant or None).
    # we never change it ourselves, a wrong guess could hide a real allergy
    if get_family(allergy) or find_allergy_ingredients(allergy):
        return True, None
    # an ingredient is in the table as itself ("paracetamol" -> "paracetamol"), these are about 1,700
    words = list(Medicine.objects.filter(name=F("ingredients")).values_list("name", flat=True)) + list(FAMILIES)
    # 0.8 = at least 80% the same letters. "penicilin" -> "penicillin", but nothing for "peanuts"
    similar = get_close_matches(allergy.lower().strip(), words, n=1, cutoff=0.8)
    return False, similar[0].capitalize() if similar else None


def find_allergy(name, ingredients, prepared_allergies):
    # returns the allergy this medicine clashes with, or None.
    # if we don't know the ingredients, the name is all we have
    for allergy, allergy_text in prepared_allergies:
        family = get_family(allergy_text)
        for ingredient in ingredients or [clean_name(name)]:
            if not ingredient:
                continue
            if family and get_family(ingredient) == family:
                return allergy
            if re.search(rf"\b{re.escape(ingredient)}\b", allergy_text):
                return allergy
    return None


# ---------- what the patient takes now ----------

def course_days(dosage):
    # "1-0-1 x 5 days" -> 5, "for 2 weeks" -> 14. None if the prescription doesn't say how long
    match = re.search(r"(every|each|once in|after)?\s*(\d+)\s*(day|week|wk|month|d\b)", dosage.lower())
    # "1 tablet every 15 days" is how often, not how long
    if not match or match.group(1):
        return None
    days = {"day": 1, "d": 1, "week": 7, "wk": 7, "month": 30}
    return int(match.group(2)) * days[match.group(3)]


def get_ingredients(med):
    # if we don't know the medicine, its own name is the best we have
    return split_ingredients(med.ingredients) or [clean_name(med.name)]


def get_doctor(name):
    # "Dr. Shah", "shah" and "Dr. Shah, MBBS, MD" are the same doctor
    name = re.sub(r"^dr\b[.\s]*", "", name.lower().strip())
    return re.split(r"[\s,(]+(?:m\.?b\.?b\.?s|m\.?d|m\.?s|d\.?n\.?b)\b", name)[0].strip(" .,")


def get_problem(reason):
    # "for hypertension" and "High BP" are the same problem
    problem = re.sub(r"^for\s+", "", reason.lower().strip())
    for names in SAME_PROBLEM:
        if problem in names:
            return names[0]
    return problem


def is_replaced(med, newer_medicines):
    # the same medicine was prescribed again later, or the same doctor changed it
    # (Telma 40 -> Telma AM). a different doctor may not know about the first medicine,
    # so then we keep both and the patient gets a "same ingredient twice" warning
    same_doctor = []
    for newer in newer_medicines:
        if newer.short_name == med.short_name:
            return True
        if med.doctor and newer.doctor == med.doctor:
            same_doctor += get_ingredients(newer)
    return all(ingredient in same_doctor for ingredient in get_ingredients(med))


def get_status(med, newer_medicines):
    # returns (status, last day of the course)
    today = date.today()
    start = med.record.day()
    days = course_days(med.value)
    until = start + timedelta(days=days) if days else None

    if med.stopped_on:
        return "stopped", med.stopped_on
    if until and until < today and not med.confirmed_on:
        return "finished", until
    if is_replaced(med, newer_medicines):
        return "replaced", None
    if until and until >= today:
        return "active", until

    # no length on the prescription, so it depends on how long ago we last heard about it
    age = (today - (med.confirmed_on or start)).days
    if age <= ASK_AFTER_DAYS:
        return "active", None
    if age <= FORGET_AFTER_DAYS:
        return "ask", None
    return "finished", None


def get_medicine_history(user):
    # every medicine of the user, newest first, with its status
    medicines = HealthEntity.objects.filter(record__user=user, type="MEDICINE")
    medicines = medicines.select_related("record", "related_symptom")
    medicines = sorted(medicines, key=lambda med: med.record.day(), reverse=True)
    for med in medicines:
        med.short_name = clean_name(med.name)
        med.doctor = get_doctor(med.record.doctor_name)
        med.problem = get_problem(med.related_symptom.name if med.related_symptom else med.reason)
    for med in medicines:
        newer = [other for other in medicines if other.record.day() > med.record.day()]
        med.status, med.until = get_status(med, newer)
    return medicines


def get_current(medicines):
    return [med for med in medicines if med.status in TAKEN_NOW]


# ---------- problems between medicines ----------

def is_for_skin(name):
    words = re.findall(r"[a-z]+", name.lower())
    return "oral" not in words and any(word in SKIN_WORDS for word in words)


def find_clashes(medicines):
    # checks every ingredient of every medicine against each other in the DDInter table
    medicines = [med for med in medicines if not is_for_skin(med.name)]
    owners = {}  # ingredient -> names of the medicines that have it
    for med in medicines:
        for ingredient in split_ingredients(med.ingredients):
            names = owners.setdefault(ingredient, [])
            if med.name not in names:
                names.append(med.name)

    clashes = []
    for pair in Interaction.objects.filter(drug_a__in=owners, drug_b__in=owners):
        for first in owners[pair.drug_a]:
            for second in owners[pair.drug_b]:
                # two ingredients in the same tablet are meant to be together
                if first != second:
                    clashes.append({
                        "id": pair.id,
                        "level": pair.level,
                        "medicines": [first, second],
                        "ingredients": [pair.drug_a, pair.drug_b],
                        "explanation": pair.explanation,
                    })
    clashes.sort(key=lambda clash: clash["level"])  # Major comes before Moderate

    # the same ingredient in two medicines = double dose without noticing
    duplicates = [{"ingredient": i, "medicines": names} for i, names in owners.items() if len(names) > 1]
    return clashes, duplicates


def find_not_checked(medicines):
    # medicines with something in them that is not in the DDInter table. the patient has to
    # know, because "no warning" would look like "everything is safe"
    ingredients = [i for med in medicines for i in get_ingredients(med)]
    known = set(Interaction.objects.filter(drug_a__in=ingredients).values_list("drug_a", flat=True).distinct())
    known.update(Interaction.objects.filter(drug_b__in=ingredients).values_list("drug_b", flat=True).distinct())
    return [med.name for med in medicines
            if not is_for_skin(med.name) and not all(i in known for i in get_ingredients(med))]


# ---------- what changed between doctors ----------

def shares_ingredient(med, old):
    return any(ingredient in get_ingredients(old) for ingredient in get_ingredients(med))


def get_change(med, old):
    # what an older medicine from another doctor has to do with the one the patient takes now
    if is_for_skin(med.name) != is_for_skin(old.name):
        return None  # a gel and a tablet are not a double dose, even with the same ingredient

    same_inside = shares_ingredient(med, old)
    same_problem = med.problem != "" and med.problem == old.problem

    if old.status in TAKEN_NOW and same_inside:
        return "twice"
    if old.status in TAKEN_NOW and same_problem:
        return "both"

    # the patient stopped the old one, so the new one took its place
    days_ago = (date.today() - old.record.day()).days
    if old.status == "stopped" and days_ago <= FORGET_AFTER_DAYS and (same_inside or same_problem):
        return "changed"
    # the same medicine, but the new doctor wrote another dose
    if old.status == "replaced" and old.short_name == med.short_name and old.value.lower() != med.value.lower():
        return "changed"
    return None


def find_changes(medicines):
    # doctors don't see what other doctors prescribe. so every medicine the patient takes now
    # is compared with the older ones from other doctors.
    # medicines = the answer of get_medicine_history(), newest first
    changes = []
    for position, med in enumerate(medicines):
        if med.status not in TAKEN_NOW or not med.doctor:
            continue
        older = [old for old in medicines[position + 1:] if old.doctor and old.doctor != med.doctor]
        # these doctors gave the same ingredient, so their other medicines are meant to go with it
        know_about_it = [old.doctor for old in older if shares_ingredient(med, old)]

        found = {"twice": [], "both": [], "changed": []}
        seen = []
        for old in older:
            if old.short_name in seen:
                continue
            seen.append(old.short_name)  # only the last time it was prescribed counts
            kind = get_change(med, old)
            if kind == "both" and old.doctor in know_about_it:
                continue
            if kind:
                found[kind].append(old)

        for kind, before in found.items():
            if before:
                inside_before = [ingredient for old in before for ingredient in get_ingredients(old)]
                changes.append({
                    "kind": kind,
                    "now": med.id,
                    "before": [old.id for old in before],
                    "ingredients": [i for i in get_ingredients(med) if i in inside_before]
                })
    # the most important ones first
    changes.sort(key=lambda change: ["twice", "both", "changed"].index(change["kind"]))
    return changes
