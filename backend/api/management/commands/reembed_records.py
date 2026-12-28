import requests
from django.core.management.base import BaseCommand

from api.ai_service import call_ai_service
from api.models import MedicalRecord
from api.views import build_embed_payload


class Command(BaseCommand):
    # use this if some records are missing in the chatbot
    # (for example because the AI service was asleep when they were saved)
    help = "Sends all medical records to the AI service again"

    def handle(self, *args, **options):
        failed = 0
        records = MedicalRecord.objects.order_by("id")
        for record in records:
            try:
                call_ai_service("/embed_record", build_embed_payload(record))
            except requests.exceptions.RequestException as e:
                failed += 1
                self.stdout.write(f"record {record.id} failed: {e}")
        self.stdout.write(f"done, {len(records) - failed} sent, {failed} failed")
