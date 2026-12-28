# fills the Medicine and Interaction tables. run it once after migrate, from your own computer:
#     python manage.py load_medicines
# it takes the data from two public sources:
#   - Indian Medicine Dataset (MIT license): 250,000 brands sold in India and their ingredients
#   - DDInter (free for non-commercial use): which ingredients clash, and how badly

import csv
import io
import re

import requests
from django.core.management.base import BaseCommand
from django.db import transaction

from api.medicines import clean_name, find_ingredients
from api.models import HealthEntity, Interaction, Medicine

MEDICINES_URL = "https://raw.githubusercontent.com/junioralive/Indian-Medicine-Dataset/main/DATA/updated_indian_medicine_data.csv"
# DDInter has one file per group of medicines (A = stomach, B = blood, ...)
INTERACTIONS_URL = "https://ddinter.scbdd.com/static/media/download/ddinter_downloads_code_{}.csv"
INTERACTION_FILES = "ABDHLPRV"

# "metoprolol succinate" and "metoprolol tartrate" are both metoprolol for us
SALT_WORDS = ["hydrochloride", "hydrobromide", "sodium", "potassium", "maleate", "succinate", "tartrate", "oxalate",
              "besylate", "besilate", "mesylate", "fumarate", "phosphate", "acetate", "propionate", "dipropionate",
              "furoate", "valerate", "decanoate", "proxetil", "axetil", "medoxomil", "gluconate", "trihydrate",
              "monohydrate", "magnesium", "calcium", "hydrate", "diethylamine", "nitrate", "bromide", "sulphate",
              "sulfate", "citrate", "ascorbate", "disodium", "disoproxil", "etexilate", "pivoxil", "anhydrous", "pamoate"]

# DDInter uses american names, our medicine list uses the indian / british ones
SAME_NAME = {
    "acetaminophen": "paracetamol",
    "paracetamol/acetaminophen": "paracetamol",
    "acetylsalicylic acid": "aspirin",
    "amoxycillin": "amoxicillin",
    "tazobactum": "tazobactam",
    "cephalexin": "cefalexin",
    "cephalexine": "cefalexin",
    "glyburide": "glibenclamide",
    "albuterol": "salbutamol",
    "levalbuterol": "levosalbutamol",
    "levothyroxine": "thyroxine",
    "valproic acid": "valproate",
    "sodium valproate": "valproate",
    "divalproex": "valproate",
    "beclomethasone": "beclometasone",
    "rifampin": "rifampicin",
    "cyclosporine": "ciclosporin",
    "torasemide": "torsemide",
    "clomiphene": "clomifene",
    "ethinylestradiol": "ethinyl estradiol",
    "vitamin d3": "vitamin d",
    "cholecalciferol": "vitamin d",
    "ferrous": "iron",
    "aluminium hydroxide": "aluminum hydroxide",
    "isosorbide-5-mononitrate": "isosorbide mononitrate",
}

# painkillers that DDInter doesn't have. they work the same way as the one on the right, so they get its clashes
CLOSE_RELATIVES = {
    "aceclofenac": "diclofenac",
    "nimesulide": "diclofenac",
    "etoricoxib": "celecoxib",
}


def clean_ingredient(text):
    # "  Metoprolol Succinate (23.75mg)" -> "metoprolol"
    text = re.sub(r"\(.*?\)", " ", text.lower())
    text = " ".join(text.split())
    text = SAME_NAME.get(text, text)
    words = text.split()
    # "calcium gluconate" or "disodium hydrogen citrate" are medicines of their own, don't shorten those
    while len(words) > 1 and words[-1] in SALT_WORDS and words[0] not in SALT_WORDS:
        words.pop()
    text = " ".join(words)
    return SAME_NAME.get(text, text)


def get_relatives(ingredient):
    return [name for name, relative in CLOSE_RELATIVES.items() if relative == ingredient]


def download_csv(url):
    response = requests.get(url, timeout=120)
    response.raise_for_status()
    return csv.DictReader(io.StringIO(response.content.decode("utf-8-sig")))


class Command(BaseCommand):
    help = "Loads the medicine list and the interaction list into the database"

    @transaction.atomic
    def handle(self, *args, **options):
        ingredients = self.load_medicines()
        self.load_interactions(ingredients)
        self.fill_old_records()

    def load_medicines(self):
        medicines = {}  # cleaned name -> what is inside
        ingredients = set()
        for row in download_csv(MEDICINES_URL):
            # salt_composition is the full list but it's often empty, then we use the two short ones
            if row["salt_composition"].strip():
                parts = row["salt_composition"].split("+")
            else:
                parts = [row["short_composition1"], row["short_composition2"]]

            inside = []
            for part in parts:
                ingredient = clean_ingredient(part)
                if ingredient and ingredient not in inside:
                    inside.append(ingredient)
                    ingredients.add(ingredient)
                    # doctors also write the ingredient itself, in both spellings ("amoxycillin 500")
                    medicines.setdefault(ingredient, ingredient)
                    medicines.setdefault(clean_name(re.sub(r"\(.*?\)", "", part)), ingredient)

            # the same brand is in the list many times (tablet, syrup, 10 or 15 pieces...), the first one wins
            brand = clean_name(row["name"])
            if brand and inside:
                medicines.setdefault(brand, " + ".join(inside))

        Medicine.objects.all().delete()
        Medicine.objects.bulk_create(
            [Medicine(name=name, ingredients=inside) for name, inside in medicines.items()], batch_size=2000)
        self.stdout.write(f"{len(medicines)} medicines, {len(ingredients)} ingredients")
        return ingredients

    def load_interactions(self, ingredients):
        levels = {}
        for letter in INTERACTION_FILES:
            for row in download_csv(INTERACTIONS_URL.format(letter)):
                # "Minor" and "Unknown" would only scare people. rows like "Diclofenac (topical)" are skin products
                if row["Level"] not in ("Major", "Moderate") or "(" in row["Drug_A"] + row["Drug_B"]:
                    continue
                first, second = clean_ingredient(row["Drug_A"]), clean_ingredient(row["Drug_B"])
                for a in [first] + get_relatives(first):
                    for b in [second] + get_relatives(second):
                        # medicines that are not sold in India only make the table bigger
                        if a != b and a in ingredients and b in ingredients:
                            pair = tuple(sorted([a, b]))
                            # two salts of the same medicine can have different levels, keep the worse one
                            if levels.get(pair) != "Major":
                                levels[pair] = row["Level"]

        # DDInter says two painkillers of this kind together are "Moderate". our stand-ins
        # need that with each other too (aceclofenac and diclofenac)
        for name, relative in CLOSE_RELATIVES.items():
            for other in [relative] + get_relatives(relative):
                if other != name:
                    levels[tuple(sorted([name, other]))] = "Moderate"

        Interaction.objects.all().delete()
        Interaction.objects.bulk_create(
            [Interaction(drug_a=a, drug_b=b, level=level) for (a, b), level in levels.items()], batch_size=2000)
        self.stdout.write(f"{len(levels)} interactions")

    def fill_old_records(self):
        # records that were saved before we had this list
        medicines = HealthEntity.objects.filter(type="MEDICINE", ingredients="")
        for med in medicines:
            med.ingredients = " + ".join(find_ingredients(med.name))
        HealthEntity.objects.bulk_update(medicines, ["ingredients"], batch_size=500)
        self.stdout.write(f"looked up {len(medicines)} medicines in old records")
