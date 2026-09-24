from datetime import timedelta

from django.utils import timezone
from apps.accounts.models import User
from apps.appointments.models import Appointment
from apps.clients.models import Client
from apps.packages.models import Package, PackagePlan
from apps.professionals.models import Professional
from tests.base import AuthenticatedAPITestCase


class PackageScopeRegressionTests(AuthenticatedAPITestCase):
    def setUp(self):
        self.owner = User.objects.create(firebase_uid="scope-a", email="a@scope.test", role=User.THERAPIST)
        self.other = User.objects.create(firebase_uid="scope-b", email="b@scope.test", role=User.THERAPIST)
        self.admin = User.objects.create(firebase_uid="scope-admin", email="admin@scope.test", role=User.ADMIN)
        self.prof = Professional.objects.create(user=self.owner, slug="scope-a", full_name="A")
        self.foreign = Professional.objects.create(user=self.other, slug="scope-b", full_name="B")
        self.patient = Client.objects.create(professional=self.prof, name="A")
        self.second = Client.objects.create(professional=self.prof, name="A2")
        self.foreign_patient = Client.objects.create(professional=self.foreign, name="B")
        self.plan = PackagePlan.objects.create(professional=self.prof, name="A", total_sessions=1, total_value=10)
        self.foreign_plan = PackagePlan.objects.create(professional=self.foreign, name="B", total_sessions=1, total_value=10)
        self.package = Package.objects.create(professional=self.prof, client=self.patient, plan=self.plan,
            name="A", total_sessions=1, total_value=10, start_date=timezone.localdate())
        self.login(self.owner)

    def payload(self, **extra):
        return {"client": self.patient.pk, "plan": self.plan.pk, "name": "Novo", "total_sessions": 1,
                "total_value": "10.00", "start_date": timezone.localdate().isoformat(), **extra}

    def test_create_and_patch_reject_foreign_plan(self):
        result = self.client.post('/api/v1/packages', self.payload(plan=self.foreign_plan.pk), format='json')
        self.assertEqual(result.status_code, 400)
        result = self.client.patch(f'/api/v1/packages/{self.package.pk}', {"plan": self.foreign_plan.pk}, format='json')
        self.assertEqual(result.status_code, 400)
        self.package.refresh_from_db()
        self.assertEqual(self.package.plan_id, self.plan.pk)
        self.assertEqual(Package.objects.count(), 1)

    def test_assignment_foreign_and_nonexistent_ids_have_same_error(self):
        for field, forbidden in [('client', self.foreign_patient.pk), ('plan', self.foreign_plan.pk)]:
            with self.subTest(field=field):
                payload = {'client': self.patient.pk, 'plan': self.plan.pk}
                foreign = self.client.post('/api/v1/packages/assign', {**payload, field: forbidden}, format='json')
                missing = self.client.post('/api/v1/packages/assign', {**payload, field: 999999}, format='json')
                self.assertEqual((foreign.status_code, missing.status_code), (400, 400))
                self.assertEqual(foreign.data['detail'], missing.data['detail'])

    def test_admin_can_assign_consistent_foreign_plan_but_not_mix_owners(self):
        self.login(self.admin)
        result = self.client.post('/api/v1/packages/assign', {'client': self.foreign_patient.pk, 'plan': self.foreign_plan.pk}, format='json')
        self.assertEqual(result.status_code, 201)
        result = self.client.post('/api/v1/packages', self.payload(professional=self.prof.pk, plan=self.foreign_plan.pk), format='json')
        self.assertEqual(result.status_code, 400)
        result = self.client.patch(f'/api/v1/packages/{self.package.pk}', {'professional': self.foreign.pk}, format='json')
        self.assertEqual(result.status_code, 400)

    def appointment(self):
        start = timezone.now() + timedelta(days=1)
        return Appointment.objects.create(professional=self.prof, client=self.patient, package=self.package,
            starts_at=start, ends_at=start + timedelta(minutes=50))

    def test_client_change_cannot_keep_previous_clients_package(self):
        appointment = self.appointment()
        response = self.client.patch(f'/api/v1/appointments/{appointment.pk}', {'client': self.second.pk}, format='json')
        self.assertEqual(response.status_code, 400)
        appointment.refresh_from_db()
        self.assertEqual((appointment.client_id, appointment.package_id), (self.patient.pk, self.package.pk))

    def test_client_change_can_explicitly_remove_package(self):
        appointment = self.appointment()
        response = self.client.patch(f'/api/v1/appointments/{appointment.pk}', {'client': self.second.pk, 'package': None}, format='json')
        self.assertEqual(response.status_code, 200)
        appointment.refresh_from_db()
        self.assertEqual((appointment.client_id, appointment.package_id), (self.second.pk, None))

    def test_unchanged_package_with_no_remaining_sessions_allows_unrelated_edit(self):
        appointment = self.appointment()
        self.assertEqual(self.package.remaining_sessions, 0)
        response = self.client.patch(f'/api/v1/appointments/{appointment.pk}', {'notes': 'Atualizada', 'package': self.package.pk}, format='json')
        self.assertEqual(response.status_code, 200)
        appointment.refresh_from_db()
        self.assertEqual(appointment.notes, 'Atualizada')

    def test_package_client_change_cannot_break_existing_appointment(self):
        self.appointment()
        response = self.client.patch(f'/api/v1/packages/{self.package.pk}', {'client': self.second.pk}, format='json')
        self.assertEqual(response.status_code, 400)
        self.package.refresh_from_db()
        self.assertEqual(self.package.client_id, self.patient.pk)
