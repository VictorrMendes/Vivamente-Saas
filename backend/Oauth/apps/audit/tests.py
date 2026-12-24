from django.test import TestCase

from apps.auth.models import OauthUser
from apps.audit.models import OauthAuditLog
from apps.audit.services import record, record_if_external_service_fails
from core.exceptions import ExternalServiceError


class OauthAuditLogModelTests(TestCase):
    def setUp(self):
        self.user = OauthUser.objects.create(
            firebase_uid="uid_1", email="ana@x.com", role="THERAPIST"
        )

    def test_creates_log_with_only_request_id_in_metadata_by_default(self):
        log = OauthAuditLog.objects.create(user=self.user, event="login")

        self.assertEqual(set(log.metadata.keys()), {"request_id"})

    def test_deleting_user_keeps_log_with_null_user(self):
        log = OauthAuditLog.objects.create(user=self.user, event="login")

        self.user.delete()
        log.refresh_from_db()

        self.assertIsNone(log.user)


class OauthAuditLogManagerTests(TestCase):
    def test_create_injects_request_id_into_metadata(self):
        log = OauthAuditLog.objects.create(event="login")

        self.assertIn("request_id", log.metadata)
        self.assertTrue(log.metadata["request_id"].startswith("req_"))

    def test_create_respects_explicit_request_id(self):
        log = OauthAuditLog.objects.create(
            event="login", metadata={"request_id": "req_explicito"}
        )

        self.assertEqual(log.metadata["request_id"], "req_explicito")


class AuditServicesTests(TestCase):
    def setUp(self):
        self.user = OauthUser.objects.create(firebase_uid="uid_2", email="bia@x.com", role="ADMIN")

    def test_record_stores_event_user_ip_and_metadata(self):
        record("role_changed", user=self.user, ip_address="10.0.0.1", role="THERAPIST")

        log = OauthAuditLog.objects.get()
        self.assertEqual((log.event, log.user, log.ip_address), ("role_changed", self.user, "10.0.0.1"))
        self.assertEqual(log.metadata["role"], "THERAPIST")

    def test_failure_of_the_external_service_is_recorded_and_the_error_goes_on(self):
        with self.assertRaises(ExternalServiceError):
            with record_if_external_service_fails(self.user, "role_change_failed", role="ADMIN"):
                raise ExternalServiceError("Firebase fora do ar")

        log = OauthAuditLog.objects.get()
        self.assertEqual((log.event, log.user, log.metadata["role"]), ("role_change_failed", self.user, "ADMIN"))

    def test_success_and_other_errors_record_nothing(self):
        with record_if_external_service_fails(self.user, "role_change_failed"):
            pass
        with self.assertRaises(ValueError):
            with record_if_external_service_fails(self.user, "role_change_failed"):
                raise ValueError("bug nosso, não é falha do serviço externo")

        self.assertEqual(OauthAuditLog.objects.count(), 0)

