from datetime import timedelta
from types import SimpleNamespace

from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import User
from apps.appointments.models import Appointment
from apps.clients.models import Client
from apps.clinical_records.models import ClinicalRecord
from apps.payments.models import Payment
from apps.professionals.models import Professional
from config.mixins import ensure_owned
from tests.base import AuthenticatedAPITestCase

MISSING_ID = 999_999


class ForeignIdLooksMissingTests(AuthenticatedAPITestCase):
    """Id de outro terapeuta responde igual a id inexistente: a API não revela que o registro existe."""

    def setUp(self):
        self.user_a = User.objects.create(firebase_uid="own-a", email="own-a@teste.com", role=User.THERAPIST)
        self.user_b = User.objects.create(firebase_uid="own-b", email="own-b@teste.com", role=User.THERAPIST)
        self.prof_a = Professional.objects.create(user=self.user_a, slug="own-a", full_name="A")
        self.prof_b = Professional.objects.create(user=self.user_b, slug="own-b", full_name="B")
        self.client_a = Client.objects.create(professional=self.prof_a, name="Cliente A")
        self.client_b = Client.objects.create(professional=self.prof_b, name="Cliente B")
        now = timezone.now()
        self.appt_b = Appointment.objects.create(
            professional=self.prof_b, client=self.client_b, starts_at=now, ends_at=now + timedelta(hours=1)
        )
        self.payment = Payment.objects.create(professional=self.prof_a, client=self.client_a, amount=10, receipt_number="REC-X")
        self.record = ClinicalRecord.objects.create(
            professional=self.prof_a, client=self.client_a, author=self.user_a, content="x"
        )
        self.login(self.user_a)

    def _send(self, method, url, body):
        response = getattr(self.client, method)(url, body, format="json")
        return response.status_code, response.json().get("detail")

    def test_foreign_and_missing_ids_get_the_same_response(self):
        endpoints = [
            ("post", "/api/v1/payments", {"amount": "10"}),
            ("patch", f"/api/v1/payments/{self.payment.id}", {}),
            ("post", "/api/v1/clinical-records", {"content": "x"}),
            ("patch", f"/api/v1/clinical-records/{self.record.id}", {}),
        ]
        fields = [
            ("client", self.client_b.id, {}),
            ("appointment", self.appt_b.id, {"client": self.client_a.id}),
        ]
        for method, url, base in endpoints:
            for field, foreign_id, extra in fields:
                with self.subTest(method=method, url=url, field=field):
                    foreign = self._send(method, url, {**base, **extra, field: foreign_id})
                    missing = self._send(method, url, {**base, **extra, field: MISSING_ID})
                    self.assertEqual(foreign, (400, f"{field}: Registro não encontrado."))
                    self.assertEqual(foreign, missing)
        self.assertEqual((Payment.objects.count(), ClinicalRecord.objects.count()), (1, 1))
        self.payment.refresh_from_db()
        self.record.refresh_from_db()
        self.assertEqual((self.payment.client_id, self.record.client_id), (self.client_a.id, self.client_a.id))

    def test_admin_payment_for_another_professionals_client(self):
        admin = User.objects.create(firebase_uid="own-admin", email="own-admin@teste.com", role=User.ADMIN)
        self.login(admin)
        body = {"professional": self.prof_a.id, "amount": "10"}
        foreign = self._send("post", "/api/v1/payments", {**body, "client": self.client_b.id})
        missing = self._send("post", "/api/v1/payments", {**body, "client": MISSING_ID})
        self.assertEqual(foreign, (400, "client: Registro não encontrado."))
        self.assertEqual(foreign, missing)
        self.assertEqual(Payment.objects.count(), 1)

    def test_admin_patch_moving_payment_to_another_professional_keeps_foreign_client_out(self):
        admin = User.objects.create(firebase_uid="own-admin", email="own-admin@teste.com", role=User.ADMIN)
        self.login(admin)
        response = self._send("patch", f"/api/v1/payments/{self.payment.id}", {"professional": self.prof_b.id})
        self.assertEqual(response, (400, "client: Registro não encontrado."))
        self.payment.refresh_from_db()
        self.assertEqual((self.payment.professional_id, self.payment.client_id), (self.prof_a.id, self.client_a.id))


class EnsureOwnedTests(SimpleTestCase):
    def setUp(self):
        self.prof = SimpleNamespace(id=1)
        self.own_client = SimpleNamespace(professional_id=1, id=10)
        self.foreign = SimpleNamespace(professional_id=2, id=20, client_id=20)

    def _error(self, client, appointment=None):
        with self.assertRaises(ValidationError) as ctx:
            ensure_owned(self.prof, client, appointment)
        return ctx.exception.detail

    def test_accepts_own_records_and_optional_appointment(self):
        ensure_owned(self.prof, self.own_client, SimpleNamespace(professional_id=1, client_id=10))
        ensure_owned(self.prof, self.own_client)

    def test_foreign_record_reads_as_missing(self):
        self.assertEqual(self._error(self.own_client, self.foreign), {"appointment": "Registro não encontrado."})
        # client é conferido primeiro, mesmo com appointment também estrangeiro.
        self.assertEqual(self._error(self.foreign, self.foreign), {"client": "Registro não encontrado."})

    def test_appointment_of_another_own_client(self):
        other_client_appt = SimpleNamespace(professional_id=1, client_id=11)
        self.assertEqual(
            self._error(self.own_client, other_client_appt),
            {"appointment": "Agendamento não pertence a este cliente."},
        )
