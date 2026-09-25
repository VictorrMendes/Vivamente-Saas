from datetime import timedelta

from django.utils import timezone

from apps.accounts.models import User
from apps.appointments.models import Appointment, AvailabilitySlot
from apps.audit.models import AuditLog
from apps.clients.models import Client
from apps.professionals.models import Professional
from apps.services.models import Service
from tests.base import AuthenticatedAPITestCase


class ProfessionalResourceAuditTests(AuthenticatedAPITestCase):
    """Todo recurso do profissional grava criação, alteração e exclusão no log de auditoria (só ids, nunca conteúdo)."""

    def setUp(self):
        self.user = User.objects.create(firebase_uid="ther-aud", email="aud@teste.com", role=User.THERAPIST)
        self.prof = Professional.objects.create(user=self.user, slug="terapeuta-aud", full_name="Aud")
        self.login(self.user)

    def _actions(self, resource, resource_id):
        logs = AuditLog.objects.filter(resource=resource, resource_id=str(resource_id))
        return sorted(logs.values_list("action", flat=True))

    def test_client_create_update_delete_are_audited(self):
        created = self.client.post("/api/v1/clients", {"name": "Ana", "email": "a@x.com", "phone": "11999990000"}, format="json")
        client_id = created.json()["data"]["id"]
        self.client.patch(f"/api/v1/clients/{client_id}", {"name": "Ana Maria"}, format="json")
        self.client.delete(f"/api/v1/clients/{client_id}")
        self.assertEqual(self._actions("client", client_id), ["create", "delete", "update"])

    def test_service_update_is_audited(self):
        service = Service.objects.create(professional=self.prof, name="Terapia", duration_minutes=50, price="150.00", modality="ONLINE")
        self.client.patch(f"/api/v1/services/{service.id}", {"name": "Terapia individual"}, format="json")
        self.assertEqual(self._actions("service", service.id), ["update"])

    def test_appointment_update_and_recurring_creation_are_audited(self):
        patient = Client.objects.create(professional=self.prof, name="Paciente")
        start = timezone.now() + timedelta(days=1)
        created = self.client.post("/api/v1/appointments", {
            "client": patient.id, "starts_at": start.isoformat(), "ends_at": (start + timedelta(minutes=50)).isoformat(),
            "recurrence": "WEEKLY", "occurrences": 3,
        }, format="json")
        self.assertEqual(created.status_code, 201)
        ids = list(Appointment.objects.values_list("id", flat=True))
        self.assertEqual(len(ids), 3)
        for appointment_id in ids:  # cada consulta da série tem o próprio registro de criação
            self.assertEqual(self._actions("appointment", appointment_id), ["create"])
        self.client.patch(f"/api/v1/appointments/{ids[0]}", {"notes": "Anotação"}, format="json")
        self.assertEqual(self._actions("appointment", ids[0]), ["create", "update"])

    def test_availability_slot_lifecycle_is_audited(self):
        start = timezone.now() + timedelta(days=2)
        created = self.client.post("/api/v1/availability", {"starts_at": start.isoformat(), "ends_at": (start + timedelta(hours=1)).isoformat()}, format="json")
        slot_id = created.json()["data"]["id"]
        self.client.delete(f"/api/v1/availability/{slot_id}")
        self.assertFalse(AvailabilitySlot.objects.filter(pk=slot_id).exists())
        self.assertEqual(self._actions("availability_slot", slot_id), ["create", "delete"])
