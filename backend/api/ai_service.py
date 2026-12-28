# all calls from django to the AI service

import logging
import os
import threading
import time

import requests
from django.db import connection

from .models import MedicalRecord

logger = logging.getLogger("api")

AI_SERVICE_URL = os.getenv("AI_SERVICE_URL", "http://localhost:8001")


def call_ai_service(path, payload, timeout=60):
    # the AI service only accepts calls from django if this key matches
    headers = {"X-Internal-Key": os.getenv("INTERNAL_API_KEY", "")}
    response = requests.post(f"{AI_SERVICE_URL}{path}", json=payload, headers=headers, timeout=timeout)
    response.raise_for_status()
    return response.json()


def call_in_background(path, payloads):
    # used for the chatbot's copy of our records, so saving and deleting don't have to wait for it.
    # one thread sends them one after the other, all at once would be too much for the free plan
    def worker():
        for payload in payloads:
            if not try_three_times(path, payload):
                logger.error("%s for record %s gave up, 'python manage.py reembed_records' fixes it",
                             path, payload["record_id"])

    threading.Thread(target=worker, daemon=True).start()


def try_three_times(path, payload):
    # the AI service sleeps on the free plan and needs ~1 minute to wake up
    for attempt in range(1, 4):
        # if the user deleted the record while we were waiting, don't bring it back in the chatbot
        if attempt > 1 and path == "/embed_record" and not record_exists(payload["record_id"]):
            return True
        try:
            call_ai_service(path, payload)
            return True
        except requests.exceptions.RequestException as e:
            logger.warning("%s for record %s failed (try %d): %s", path, payload["record_id"], attempt, e)
            time.sleep(10 * attempt)
    return False


def record_exists(record_id):
    try:
        return MedicalRecord.objects.filter(id=record_id).exists()
    finally:
        # django only closes connections of normal requests, not of our own threads
        connection.close()
