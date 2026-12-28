# the made up patient behind "Try it with a sample patient" on the landing page

from datetime import date, timedelta

NAME = "Aarav"
ALLERGIES = "Penicillin"

# the family doctor, a second clinic, and the heart doctor. they don't see what the others prescribe
IYER, DESHMUKH, RAO = "Dr. Meera Iyer", "Dr. Rohan Deshmukh", "Dr. Kavita Rao"
PRESSURE, HEART = "High blood pressure", "Irregular heartbeat"

# written as text because the real records are saved like that too
TRANSCRIPT = """Doctor: Your heartbeat is a bit irregular. I want to start you on a blood thinner.
Patient: Is that a strong medicine?
Doctor: It needs some care. Take Warf 5 at night, and Met XL 25 in the morning.
Patient: And my blood pressure tablet?
Doctor: Keep taking that one. Always tell other doctors that you take a blood thinner."""

# (days ago, doctor, summary, symptom, blood pressure, pulse, temperature, medicines).
# "days ago" and not a date, so the last visit is always this week
VISITS = [
    (400, IYER, "First visit for high blood pressure. Started on Telma 40.", PRESSURE, "158/98", "92", "98.4 F",
     [("Telma 40", "1-0-0", PRESSURE)]),
    (365, IYER, "Blood pressure is still high, so a second tablet was added.", PRESSURE, "149/94", "88", "98.6 F",
     [("Telma 40", "1-0-0", PRESSURE), ("Amlong 5", "0-0-1", PRESSURE)]),
    (310, DESHMUKH, "Fever for two days, treated with an antibiotic.", "Fever", "144/92", "96", "101.2 F",
     [("Azithral 500", "1-0-0, 3 days", "Fever"), ("Dolo 650", "1-1-1, 5 days", "Fever")]),
    (266, IYER, "Blood pressure is getting better. Same tablets.", PRESSURE, "138/88", "82", "",
     [("Telma 40", "1-0-0", PRESSURE), ("Amlong 5", "0-0-1", PRESSURE)]),
    (202, DESHMUKH, "Both blood pressure tablets were replaced by one that has both inside.", PRESSURE, "134/86", "79",
     "", [("Telma AM", "1-0-0", PRESSURE)]),
    (132, IYER, "Itchy skin rash on the arm.", "Itching", "131/84", "77", "",
     [("Cetirizine 10", "0-0-1, 10 days", "Itching"), ("Candid B cream", "twice a day, 2 weeks", "Skin rash")]),
    (100, IYER, "Acidity after meals. Blood pressure is fine.", "Acidity", "128/82", "74", "98.4 F",
     [("Telma AM", "1-0-0", PRESSURE), ("Pan 40", "1-0-0, before food", "Acidity")]),
    (70, RAO, "Irregular heartbeat. Started on a blood thinner.", HEART, "128/82", "78", "",
     [("Warf 5", "0-0-1", HEART), ("Met XL 25", "1-0-0", HEART)]),
    (20, IYER, "Regular check. Met XL is now taken twice a day.", PRESSURE, "124/80", "72", "98.4 F",
     [("Telma AM", "1-0-0", PRESSURE), ("Met XL 25", "1-0-1", HEART)]),
    (4, DESHMUKH, "Knee pain after a long walk.", "Knee pain", "126/80", "74", "",
     [("Zerodol P", "1-0-1, 10 days", "Knee pain"), ("Famocid 20", "0-0-1", "Acidity")]),
    (2, IYER, "Sore throat with fever.", "Sore throat", "128/82", "80", "100.2 F",
     [("Augmentin 625", "1-0-1, 7 days", "Sore throat"), ("Dolo 650", "1-1-1, 5 days", "Fever")]),
]

# (days ago, results). a result = name, value, normal range, flag
LAB_REPORTS = [
    (300, [("Cholesterol", "238 mg/dL", "< 200", "High"), ("Fasting glucose", "118 mg/dL", "70 - 100", "High"),
           ("HbA1c", "6.3 %", "4.0 - 5.6", "High"), ("Hemoglobin", "13.8 g/dL", "13.0 - 17.0", ""),
           ("Creatinine", "0.9 mg/dL", "0.7 - 1.3", "")]),
    (48, [("Cholesterol", "212 mg/dL", "< 200", "High"), ("Fasting glucose", "98 mg/dL", "70 - 100", ""),
          ("HbA1c", "5.9 %", "4.0 - 5.6", "High"), ("Hemoglobin", "14.1 g/dL", "13.0 - 17.0", ""),
          ("Creatinine", "0.9 mg/dL", "0.7 - 1.3", "")]),
]


def get_date(days_ago):
    return str(date.today() - timedelta(days=days_ago))


def get_sample_records():
    # in the same form as the answer of the AI, so create_record() can save them like any other record
    records = []
    for days_ago, doctor, summary, symptom, pressure, pulse, temperature, medicines in VISITS:
        records.append({
            "document_type": "Consultation Recording" if doctor == RAO else "Prescription",
            "visit_date": get_date(days_ago),
            "doctor_name": doctor,
            "summary": summary,
            "symptoms": [symptom],
            "medicines": [{"name": name, "dosage": dosage, "reason": reason} for name, dosage, reason in medicines],
            "vitals": {"bp": pressure, "pulse": pulse, "temp": temperature},
            "transcript": TRANSCRIPT if doctor == RAO else "",
        })
    for days_ago, results in LAB_REPORTS:
        records.append({
            "document_type": "Lab Report",
            "visit_date": get_date(days_ago),
            "summary": "Routine blood test.",
            "lab_results": [{"name": name, "value": value, "ref_range": normal, "flag": flag}
                            for name, value, normal, flag in results],
        })
    return records
