# what main.py, extraction.py and rag_chain.py need to talk to gemini
import logging
import os
import time

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()
logger = logging.getLogger("ai_service")

GEMINI_API_KEY = (os.getenv("GENAI_API_KEY") or "").strip()
if not GEMINI_API_KEY:
    logger.warning("GENAI_API_KEY not found - the chat and the gemini reader will not work.")

# we use the first model, the others are only tried when it fails. every model has its own free
# limit (15 requests per minute), so when one is used up the next one still works.
# the smarter model comes last, because on the free plan it is often overloaded and takes very long
DOCUMENT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-helium"]
# in the chat somebody is waiting for the answer, so only the fast ones
CHAT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]


def is_quota_error(e):
    text = str(e).lower()
    return "429" in text or "resource_exhausted" in text


def is_account_error(e):
    # wrong key, or google blocked the account.
    # quota errors also have the word "billing" in them, but they are not a problem with the account
    text = str(e).lower()
    return not is_quota_error(e) and ("permission_denied" in text or "billing" in text or "api key" in text)


def friendly_error(e, message):
    # we never show the raw error, it can have internal details in it.
    # the frontend looks for the word "quota" to show its own message
    if is_quota_error(e):
        return "The AI quota is used up for now, please try again later."
    if is_account_error(e):
        return "Gemini is switched off right now because of a problem with the account."
    return message


def ask_gemini(contents, schema=None, models=DOCUMENT_MODELS, timeout=45, time_limit=60):
    # tries the models one by one until one answers, and returns the text of the answer.
    # timeout is for one model, after time_limit seconds we don't start another one
    if not GEMINI_API_KEY:
        raise Exception("no gemini api key")
    client = genai.Client(api_key=GEMINI_API_KEY)
    config = {
        "thinking_config": {"thinking_level": "low"},  # more thinking is a lot slower
        "http_options": {"timeout": timeout * 1000},  # in milliseconds
    }
    if schema:
        # then gemini has to answer in exactly this shape
        config["response_mime_type"] = "application/json"
        config["response_json_schema"] = schema

    started = time.time()
    last_error = None
    for model in models:
        if last_error and time.time() - started > time_limit:
            break
        try:
            answer = client.models.generate_content(model=model, contents=contents, config=config)
            if answer.text:
                return answer.text
            last_error = Exception(f"{model} gave an empty answer")
        except Exception as e:
            last_error = e
            if is_account_error(e):
                break  # every other model will say the same
        logger.warning("Gemini model %s failed: %s", model, last_error)
    raise last_error


def make_part(data, mime_type):
    # a file the way gemini wants it
    return types.Part.from_bytes(data=data, mime_type=mime_type)
