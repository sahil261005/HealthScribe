# the functions gemini can call to look something up in the records of the patient.
# searching by meaning finds the right visit, but it can't count, compare or sort by date.
# these functions are normal code, so a count or a highest value is always right
import re

from langchain_core.tools import tool

# more than this would make the answers slow
MAX_LINES = 80
MAX_FULL_VISITS = 5

# what the user sees while a function runs
STEPS = {
    "find_visits": "Going through your visits",
    "find_medicines": "Checking your medicines",
    "find_readings": "Comparing your readings",
    "get_warnings": "Looking for clashes",
    "search_records": "Searching your records again",
}

# without this gemini sometimes forgot the antibiotic eye drops
GROUP_HINT = "For a group like antibiotics check every line. Eye drops, creams and syrups count too."

# the status comes from django
STATUS = {
    "active": "takes it now",
    "ask": "not sure if still taking it",
    "finished": "finished",
    "replaced": "replaced by a newer prescription",
    "stopped": "stopped",
}

# the search works better with the full words ("what was my temperature")
VITAL_NAMES = {"temp": "Temperature (temp)", "bp": "Blood Pressure (BP)", "pulse": "Pulse / Heart Rate"}


# ---------- records as text ----------

def build_record_text(record):
    # everything in a record. we embed this text, and gemini reads it to answer a question
    lines = [f"Medical Record from {record['upload_date']}", f"Category: {record['category']}"]
    if record["doctor_name"]:
        lines.append(f"Doctor: {record['doctor_name']}")
    if record["symptoms"]:
        lines.append(f"Symptoms: {', '.join(record['symptoms'])}")

    medicines = []
    for med in record["medicines"]:
        text = med.get("name", "Unknown")
        if med.get("dosage"):
            text += f" ({med['dosage']})"
        if med.get("reason"):
            text += f" for {med['reason']}"
        medicines.append(text)
    if medicines:
        lines.append(f"Medicines: {'; '.join(medicines)}")

    vitals = [f"{VITAL_NAMES.get(name.lower(), name)}: {value}" for name, value in record["vitals"].items() if value]
    if vitals:
        lines.append(f"Vitals: {', '.join(vitals)}")
    if record["allergies"]:
        lines.append(f"Allergies: {', '.join(record['allergies'])}")

    labs = []
    for lab in record.get("lab_results") or []:
        text = f"{lab.get('name', '')}: {lab.get('value', '')}"
        if lab.get("ref_range"):
            text += f" (normal range {lab['ref_range']})"
        if lab.get("flag"):
            text += f" [{lab['flag']}]"
        labs.append(text)
    if labs:
        lines.append(f"Lab results: {'; '.join(labs)}")
    if record.get("summary"):
        lines.append(f"Summary: {record['summary']}")
    return "\n".join(lines)


def full_visit(record):
    return f"[visit {record['record_id']}]\n{build_record_text(record)}"


def short_visit(record):
    # one visit in one line
    names = [med["name"] for med in record["medicines"]]
    parts = [record["date"], record["category"], record["doctor_name"], ", ".join(record["symptoms"]), ", ".join(names)]
    return f"[visit {record['record_id']}] " + " | ".join(part for part in parts if part)


def join_lines(lines):
    if len(lines) > MAX_LINES:
        lines = lines[:MAX_LINES] + [f"... and {len(lines) - MAX_LINES} more"]
    return "\n".join(lines)


def first_number(text):
    # "139/75" -> 139, "7.9 %" -> 7.9, "1,200" -> 1200
    match = re.search(r"\d+(\.\d+)?", text.replace(",", ""))
    return float(match.group()) if match else None


# ---------- the functions ----------

def get_tools(data, search):
    # data = what django knows about the logged in patient, search = finds records by meaning.
    # the functions are inside this one so they can only see the data of this patient.
    # gemini reads the text in """ """ to know what a function does and when to use it

    @tool
    def find_visits(word: str = "", doctor: str = "", from_date: str = "", to_date: str = "") -> str:
        """Finds all visits that fit, newest first, and counts them. Use it for "how many", "first time",
        "last time" and for dates. Leave out the filters you don't need.
        word: has to be in the record, for example "fever" or "Lab Report". Use only one word.
        doctor: last name of the doctor. from_date, to_date: like "2026-03-31"."""
        found = []
        for record in data["records"]:
            if word and word.lower() not in build_record_text(record).lower():
                continue
            if doctor and doctor.lower() not in record["doctor_name"].lower():
                continue
            if (from_date and record["date"] < from_date) or (to_date and record["date"] > to_date):
                continue
            found.append(record)
        show = full_visit if len(found) <= MAX_FULL_VISITS else short_visit
        return f"{len(found)} visits found.\n" + join_lines([show(record) for record in found])

    @tool
    def find_medicines(word: str = "") -> str:
        """All medicines that were ever prescribed, newest first, with dose, doctor, what is inside and if
        the patient still takes them. Use it for questions like "which antibiotics did I have" or "when did I start Telma".
        word: has to be in the name, the ingredients or the reason. Leave it empty for a group like antibiotics."""
        lines = []
        matches = []
        for med in data["medicines"]:
            text = f"{med['name']} ({med['dosage'] or 'no dose written'}), contains {', '.join(med['ingredients']) or 'unknown'}"
            if med["reason"]:
                text += f", for {med['reason']}"
            line = f"[visit {med['record_id']}] {med['date']}: {text}, {med['doctor_name']}, {STATUS[med['status']]}"
            lines.append(line)
            if word.lower() in text.lower():
                matches.append(line)
        if not matches:
            # nobody writes "antibiotic" on a prescription, but gemini knows which of these are one
            return f"No medicine has the word {word} in it. These are all medicines. {GROUP_HINT}\n" + join_lines(lines)
        if not word:
            return f"{len(matches)} prescriptions found. {GROUP_HINT}\n" + join_lines(matches)
        return f"{len(matches)} prescriptions found.\n" + join_lines(matches)

    @tool
    def find_readings(name: str) -> str:
        """All values of one vital or lab test over time, newest first, with the lowest and the highest one.
        Use it for "is it getting better", "highest", "average" or to compare values.
        name: "blood pressure", "pulse", "temperature" or a lab test like "HbA1c"."""
        readings = []  # (number, line)
        names = set()
        for record in data["records"]:
            values = [(VITAL_NAMES.get(vital.lower(), vital), value, "") for vital, value in record["vitals"].items()]
            values += [(lab["name"], lab["value"], lab.get("flag")) for lab in record["lab_results"]]
            for label, value, flag in values:
                if not value:
                    continue
                names.add(label)
                if name.lower() in label.lower():
                    line = f"[visit {record['record_id']}] {record['date']}: {label} {value} {flag or ''}".strip()
                    readings.append((first_number(value), line))
        if not readings:
            return f"No values for {name}. There are only values for: {', '.join(sorted(names)) or 'nothing'}"

        answer = f"{len(readings)} values found.\n" + join_lines([line for number, line in readings])
        readings = [reading for reading in readings if reading[0] is not None]
        if readings:
            answer += f"\nLowest: {min(readings)[1]}\nHighest: {max(readings)[1]}"
        return answer

    @tool
    def get_warnings() -> str:
        """Problems with the medicines the patient takes now: allergies, medicines that clash, the same
        ingredient twice, and where doctors prescribed something different for the same thing."""
        medicines = {}  # id -> how we write this medicine
        for med in data["medicines"]:
            medicines[med["id"]] = f"{med['name']} from {med['doctor_name'] or 'unknown doctor'} [visit {med['record_id']}]"

        lines = []
        for med in data["medicines"]:
            if med["allergy"] and med["status"] in ("active", "ask"):
                lines.append(f"Allergy: {medicines[med['id']]}, the patient is allergic to {med['allergy']}")
        for clash in data["clashes"]:
            lines.append(f"{clash['level']} clash: {' and '.join(clash['medicines'])}. {clash['explanation']}")
        for duplicate in data["duplicates"]:
            lines.append(f"Double: {duplicate['ingredient']} is in {' and '.join(duplicate['medicines'])}")
        for change in data["changes"]:
            before = " and ".join(medicines[i] for i in change["before"])
            meaning = {"twice": "has the same ingredient as", "both": "is for the same problem as",
                       "changed": "was prescribed after"}[change["kind"]]
            lines.append(f"Doctors: {medicines[change['now']]} {meaning} {before}")
        return "\n".join(lines) or "No problems found."

    @tool
    def search_records(text: str) -> str:
        """Finds the 5 visits that fit a text best, by meaning and not by exact words. Use it when the
        question is about something you talked about before, or when find_visits found nothing."""
        ids = search(text)
        return "\n\n".join(full_visit(record) for record in data["records"] if record["record_id"] in ids) or "Nothing found."

    return [find_visits, find_medicines, find_readings, get_warnings, search_records]
