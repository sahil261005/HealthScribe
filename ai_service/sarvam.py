# sarvam is an indian AI company. we use it for documents in hindi, marathi and other indian languages:
#   1. read_text() - their OCR (sarvam vision) turns the photo or pdf into text
#   2. fill_form() - a language model that also runs at sarvam sorts this text into our form
# it doesn't need gemini, so it also works when gemini is down.
# reading costs 0.50 rupees per page and the form about 0.02. a new account has 100 rupees for free
import logging
import os
import time
from datetime import date

import requests
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger("ai_service")

SARVAM_API_KEY = (os.getenv("SARVAM_API_KEY") or "").strip()
if not SARVAM_API_KEY:
    logger.warning("SARVAM_API_KEY not found - the sarvam reader will not work.")

HEADERS = {"api-subscription-key": SARVAM_API_KEY}
JOB_URL = "https://api.sarvam.ai/doc-ai/v1/job"
CHAT_URL = "https://api.sarvam.ai/v2/chat/completions"

# sarvam's own model (sarvam-105b) wrote the same medicine twice in our test, this one didn't
FORM_MODEL = "glm5.3-flash"

# stops visitors from using up all the credits in one day, counted for all users together.
# it's only kept in memory, so it starts at 0 again after a restart
PAGES_PER_DAY = 40
pages_read = {}  # date -> number of pages

SARVAM_LANGUAGES = ["hi-IN", "mr-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "od-IN", "pa-IN", "ta-IN", "te-IN",
                    "ur-IN", "en-IN"]


def read_text(files, language):
    # files = [{"mime_type": ..., "data": ...}], all pages of one document.
    # upload them -> ask again and again until sarvam is done -> get the text
    today = date.today()
    if pages_read.get(today, 0) >= PAGES_PER_DAY:
        raise Exception("enough sarvam pages for today")

    response = requests.post(
        f"{JOB_URL}/parse",
        headers=HEADERS,
        # the name is always "document" because file names often have the patient's name in them
        files=[("file", ("document", file["data"], file["mime_type"])) for file in files],
        # mixed = printed and handwritten text on the same page, like on most prescriptions
        data={"language": language, "content_type": "mixed", "output_format": "md"},
        timeout=40
    )
    response.raise_for_status()
    job_id = response.json()["job_id"]

    status = ""
    started = time.time()
    while status not in ("completed", "partially_completed"):
        if status in ("failed", "rejected"):
            raise Exception(f"sarvam could not read it ({status})")
        if time.time() - started > 60:
            raise Exception("sarvam took too long")
        time.sleep(1)
        response = requests.get(f"{JOB_URL}/{job_id}/status", headers=HEADERS, timeout=10)
        response.raise_for_status()
        status = response.json()["status"]
    pages_read[today] = pages_read.get(today, 0) + response.json()["usage"]["pages_total"]

    response = requests.get(f"{JOB_URL}/{job_id}/results", headers=HEADERS, timeout=15)
    response.raise_for_status()
    texts = []
    for document in response.json()["documents"]:
        for page in document["pages"]:
            blocks = sorted(page["blocks"], key=lambda block: block["reading_order"])
            texts += [block["text"] for block in blocks]
    text = "\n".join(texts).strip()
    if not text:
        raise Exception("sarvam found no text")
    return text


def fill_form(prompt, schema):
    # returns the answer as json text in the shape of the schema, the same as ask_gemini()
    response = requests.post(CHAT_URL, headers=HEADERS, timeout=45, json={
        "model": FORM_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0,  # always the most likely answer, we don't want it to be creative
        "reasoning_effort": None,  # no thinking, it only has to sort the text
        "response_format": {"type": "json_schema", "json_schema": {"name": "record", "strict": True, "schema": schema}}
    })
    response.raise_for_status()
    return response.json()["choices"][0]["message"]["content"]
