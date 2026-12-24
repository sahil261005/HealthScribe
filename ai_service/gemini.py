# what main.py, extraction.py and rag_chain.py need to talk to gemini
import logging
import os
import time

import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger("ai_service")

GEMINI_API_KEY = (os.getenv("GENAI_API_KEY") or "").strip()
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
else:
    logger.warning("GENAI_API_KEY not found - AI features will not work.")

# we use the first one, the others are only tried when it fails (quota used up, too busy...)
GEMINI_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.5-flash",
    "gemini-3-flash-preview",
]


def is_quota_error(e):
    text = str(e).lower()
    return "429" in text or "quota" in text or "resource_exhausted" in text or "resource exhausted" in text


def is_account_error(e):
    # wrong key or no billing
    text = str(e).lower()
    return "permission_denied" in text or "billing" in text or "api key" in text or text.startswith("403")


def friendly_error(e, message):
    # we never show the raw error, it can have internal details in it.
    # the frontend looks for the word "quota" to show its own message
    if is_quota_error(e):
        return "The AI quota is used up for now, please try again later."
    if is_account_error(e):
        return "The AI is switched off right now because of a problem with the Gemini account."
    return message


def ask_gemini(contents, config=None, timeout=45, time_limit=60):
    # tries the models one by one until one answers.
    # timeout is for one model, after time_limit seconds we don't start another one
    started = time.time()
    last_error = None
    for model_name in GEMINI_MODELS:
        if last_error and time.time() - started > time_limit:
            break
        try:
            model = genai.GenerativeModel(model_name)
            return model.generate_content(contents, generation_config=config, request_options={"timeout": timeout})
        except Exception as e:
            logger.warning("Gemini model %s failed: %s", model_name, e)
            last_error = e
            if is_account_error(e):
                break  # every other model will say the same
    raise last_error
