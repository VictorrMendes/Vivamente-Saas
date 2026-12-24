from datetime import timedelta

from django.utils import timezone

from apps.accounts.models import User
from apps.appointments.models import Appointment
from apps.clients.models import Client
from apps.packages.models import Package
from apps.professionals.models import Professional
from tests.base import AuthenticatedAPITestCase


class NoShowTests(AuthenticatedAPITestCase):
    """Falta = o paciente confirmou e não veio: a sessão do pacote é consumida e o horário continua ocupado."""

    def setUp(self):
        self.user = User.objects.create(firebase_uid="ther-ns", email="ns@teste.com", role=User.THERAPIST)
        self.other = User.objects.create(firebase_uid="ther-ns2", email="ns2@teste.com", role=User.THERAPIST)
        self.prof = Professional.objects.create(user=self.user, slug="terapeuta-ns", full_name="NS")
        Professional.objects.create(user=self.other, slug="terapeuta-ns2", full_name="NS2")
        self.patient = Client.objects.create(professional=self.prof, name="Paciente")
        self.package = Package.objects.create(
            professional=self.prof, client=self.patient, name="4 sessões", total_sessions=4,
            total_value="600.00", start_date=timezone.localdate(),
        )
        self.start = timezone.now() - timedelta(hours=2)  # a consulta já passou
        self.login(self.user)

    def _appt(self, status=Appointment.CONFIRMED, start=None, package=True):
        start = start or self.start
        return Appointment.objects.create(
            professional=self.prof, client=self.patient, starts_at=start, ends_at=start + timedelta(minutes=50),
            status=status, package=self.package if package else None,
        )

    def _no_show(self, appt):
        return self.client.patch(f"/api/v1/appointments/{appt.id}/no-show")

    def test_confirmed_appointment_in_the_past_becomes_no_show_and_keeps_consuming_the_session(self):
        appt = self._appt()
        self.assertEqual(self.package.remaining_sessions, 3)
        response = self._no_show(appt)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["status"], Appointment.NO_SHOW)
        self.assertEqual(self.package.remaining_sessions, 3)  # a falta continua contando como usada
        appt.status = Appointment.CANCELLED
        appt.save()
        self.assertEqual(self.package.remaining_sessions, 4)  # ao contrário do cancelamento, que devolve

    def test_only_a_confirmed_appointment_can_be_marked_the_patient_must_have_confirmed(self):
        for status in (Appointment.PENDING, Appointment.CANCELLED, Appointment.DECLINED, Appointment.COMPLETED, Appointment.IN_PROGRESS):
            with self.subTest(status=status):
                appt = self._appt(status)
                response = self._no_show(appt)
                self.assertEqual(response.status_code, 400)
                if status == Appointment.PENDING:
                    self.assertIn("precisa ter confirmado", response.content.decode())
                appt.refresh_from_db()
                self.assertEqual(appt.status, status)
                appt.delete()

    def test_cannot_mark_a_future_appointment(self):
        future = self._appt(start=timezone.now() + timedelta(hours=3))
        response = self._no_show(future)
        self.assertEqual(response.status_code, 400)
        self.assertIn("depois do horário", response.content.decode())
        future.refresh_from_db()
        self.assertEqual(future.status, Appointment.CONFIRMED)

    def test_the_slot_stays_occupied(self):
        appt = self._appt()
        self._no_show(appt)
        clash = self.client.post("/api/v1/appointments", {
            "client": self.patient.id, "starts_at": appt.starts_at.isoformat(),
            "ends_at": appt.ends_at.isoformat(),
        }, format="json")
        self.assertEqual(clash.status_code, 400)

    def test_undo_goes_back_to_confirmed_and_nothing_else_leaves_no_show(self):
        appt = self._appt()
        self._no_show(appt)
        self.assertEqual(self.client.patch(f"/api/v1/appointments/{appt.id}/cancel").status_code, 400)
        self.assertEqual(self.client.patch(f"/api/v1/appointments/{appt.id}/complete").status_code, 400)
        undone = self.client.patch(f"/api/v1/appointments/{appt.id}/confirm")
        self.assertEqual(undone.status_code, 200)
        self.assertEqual(undone.json()["data"]["status"], Appointment.CONFIRMED)

    def test_undo_keeps_who_confirmed(self):
        # Desfazer a falta não é uma nova confirmação: quem confirmou continua sendo o paciente.
        appt = self._appt()
        appt.confirmation_source = "PATIENT"
        appt.save()
        self._no_show(appt)
        self.assertEqual(self.client.patch(f"/api/v1/appointments/{appt.id}/confirm").status_code, 200)
        appt.refresh_from_db()
        self.assertEqual(appt.confirmation_source, "PATIENT")

    def test_notes_and_price_stay_editable_but_the_schedule_does_not(self):
        appt = self._appt()
        self._no_show(appt)
        url = f"/api/v1/appointments/{appt.id}"
        self.assertEqual(self.client.patch(url, {"notes": "Não avisou", "price": "150.00"}, format="json").status_code, 200)
        moved = (appt.starts_at + timedelta(days=1)).isoformat()
        self.assertEqual(self.client.patch(url, {"starts_at": moved}, format="json").status_code, 400)

    def test_another_professional_cannot_mark_it(self):
        appt = self._appt()
        self.login(self.other)
        self.assertEqual(self._no_show(appt).status_code, 404)
        appt.refresh_from_db()
        self.assertEqual(appt.status, Appointment.CONFIRMED)
