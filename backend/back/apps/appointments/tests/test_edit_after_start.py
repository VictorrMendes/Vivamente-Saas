from datetime import timedelta

from django.utils import timezone

from apps.accounts.models import User
from apps.appointments.models import Appointment
from apps.clients.models import Client
from apps.professionals.models import Professional
from tests.base import AuthenticatedAPITestCase


class EditAfterStartTests(AuthenticatedAPITestCase):
    """Depois do início do atendimento só observações e valor mudam; antes, tudo; cancelada/recusada, nada."""

    def setUp(self):
        self.user = User.objects.create(firebase_uid="ther-edit", email="e@teste.com", role=User.THERAPIST)
        self.prof = Professional.objects.create(user=self.user, slug="terapeuta-edit", full_name="E")
        self.patient = Client.objects.create(professional=self.prof, name="Paciente")
        self.other = Client.objects.create(professional=self.prof, name="Outro")
        self.start = timezone.now() + timedelta(days=1)
        self.login(self.user)

    def _appt(self, status, **extra):
        return Appointment.objects.create(
            professional=self.prof, client=self.patient, starts_at=self.start,
            ends_at=self.start + timedelta(minutes=50), status=status, price="100.00", notes="Antes", **extra,
        )

    def _patch(self, appt, data):
        return self.client.patch(f"/api/v1/appointments/{appt.id}", data, format="json")

    def test_notes_and_price_can_be_corrected_after_the_session(self):
        for status in (Appointment.IN_PROGRESS, Appointment.COMPLETED):
            with self.subTest(status=status):
                appt = self._appt(status, started_at=self.start)
                response = self._patch(appt, {"notes": "Depois da sessão", "price": "180.00"})
                self.assertEqual(response.status_code, 200)
                appt.refresh_from_db()
                self.assertEqual((appt.notes, str(appt.price), appt.status), ("Depois da sessão", "180.00", status))
                appt.delete()

    def test_schedule_client_and_package_stay_frozen_after_the_start(self):
        appt = self._appt(Appointment.COMPLETED, started_at=self.start)
        for field, value in (
            ("starts_at", (self.start + timedelta(hours=3)).isoformat()),
            ("ends_at", (self.start + timedelta(hours=4)).isoformat()),
            ("client", self.other.id),
            ("modality", "IN_PERSON"),
        ):
            with self.subTest(field=field):
                response = self._patch(appt, {field: value})
                self.assertEqual(response.status_code, 400)
        appt.refresh_from_db()
        self.assertEqual((appt.client_id, appt.status), (self.patient.id, Appointment.COMPLETED))  # nada mudou, nem o status

    def test_resending_unchanged_fields_is_not_an_error(self):
        appt = self._appt(Appointment.IN_PROGRESS, started_at=self.start)
        response = self._patch(appt, {"client": self.patient.id, "notes": "Só notas mudam"})
        self.assertEqual(response.status_code, 200)

    def test_pending_and_confirmed_keep_full_editing(self):
        for status in (Appointment.PENDING, Appointment.CONFIRMED):
            with self.subTest(status=status):
                appt = self._appt(status)
                self.assertEqual(self._patch(appt, {"client": self.other.id}).status_code, 200)
                appt.delete()

    def test_cancelled_and_declined_ask_to_reopen_first(self):
        for status in (Appointment.CANCELLED, Appointment.DECLINED):
            with self.subTest(status=status):
                appt = self._appt(status)
                response = self._patch(appt, {"notes": "x"})
                self.assertEqual(response.status_code, 400)
                self.assertIn("reabra", response.content.decode())
                appt.delete()
