from django.core.cache import cache
from django.utils import timezone

from apps.accounts.models import User
from apps.clients.models import Client
from apps.packages.models import Package, PackagePlan
from apps.professionals.models import Professional
from tests.base import AuthenticatedAPITestCase


class QAInputValidationTests(AuthenticatedAPITestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create(firebase_uid="qa-input", email="qa@example.com", role=User.THERAPIST)
        self.prof = Professional.objects.create(user=self.user, slug="qa-input", full_name="QA", bio="Original")
        self.patient = Client.objects.create(professional=self.prof, name="Paciente")
        self.login(self.user)

    def test_public_profile_bio_rejects_overflow_and_accepts_boundary(self):
        url = f"/api/v1/professionals/{self.prof.pk}/public-profile"
        self.assertEqual(self.client.patch(url, {"bio": "x" * 2001}, format="json").status_code, 400)
        self.prof.refresh_from_db()
        self.assertEqual(self.prof.bio, "Original")
        self.assertEqual(self.client.patch(url, {"bio": "x" * 2000}, format="json").status_code, 200)

    def test_package_create_and_patch_reject_invalid_session_count_and_value(self):
        payload = {"client": self.patient.pk, "name": "P", "total_sessions": 1,
                   "total_value": "0.00", "start_date": timezone.localdate().isoformat()}
        package = Package.objects.create(professional=self.prof, client=self.patient, name="P",
            total_sessions=1, total_value=0, start_date=timezone.localdate())
        for field, value in (("total_sessions", 0), ("total_sessions", -1), ("total_value", "-0.01")):
            with self.subTest(field=field, value=value):
                self.assertEqual(self.client.post("/api/v1/packages", {**payload, field: value}, format="json").status_code, 400)
                self.assertEqual(self.client.patch(f"/api/v1/packages/{package.pk}", {field: value}, format="json").status_code, 400)
        self.assertEqual(Package.objects.count(), 1)
        package.refresh_from_db()
        self.assertEqual((package.total_sessions, package.total_value), (1, 0))
        self.assertEqual(self.client.post("/api/v1/packages", payload, format="json").status_code, 201)

    def test_plan_validity_limits_on_create_and_patch(self):
        payload = {"name": "P", "total_sessions": 1, "total_value": "10.00"}
        plan = PackagePlan.objects.create(professional=self.prof, **payload)
        for days in (-1, 0, 3651, 2147483647):
            with self.subTest(days=days):
                self.assertEqual(self.client.post("/api/v1/package-plans", {**payload, "validity_days": days}, format="json").status_code, 400)
                self.assertEqual(self.client.patch(f"/api/v1/package-plans/{plan.pk}", {"validity_days": days}, format="json").status_code, 400)
        for days in (None, 1, 3650):
            with self.subTest(valid_days=days):
                self.assertEqual(self.client.patch(f"/api/v1/package-plans/{plan.pk}", {"validity_days": days}, format="json").status_code, 200)

    def test_assignment_rejects_legacy_overflow_and_date_overflow_without_writing(self):
        plan = PackagePlan.objects.create(professional=self.prof, name="P", total_sessions=1,
            total_value=10, validity_days=2147483647)
        payload = {"client": self.patient.pk, "plan": plan.pk}
        self.assertEqual(self.client.post("/api/v1/packages/assign", payload, format="json").status_code, 400)
        plan.validity_days = 1
        plan.save()
        self.assertEqual(self.client.post("/api/v1/packages/assign", {**payload, "start_date": "9999-12-31"}, format="json").status_code, 400)
        self.assertFalse(Package.objects.exists())
