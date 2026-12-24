from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from apps.audit.models import OauthAuditLog
from apps.auth.models import OauthUser
from apps.sessions.models import OauthSession
from core.exceptions import ExternalServiceError


class SessionListViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )
        self.other_user = OauthUser.objects.create(
            firebase_uid="uid_other", email="bia@x.com", role="THERAPIST"
        )
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    def test_lists_only_own_sessions(self):
        OauthSession.objects.create(user=self.user)
        OauthSession.objects.create(user=self.other_user)

        response = self.client.get("/oauth/v1/sessions")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["data"]), 1)

    @patch("apps.sessions.views.services.revoke_refresh_tokens")
    def test_delete_revokes_all_own_sessions(self, mock_revoke):
        OauthSession.objects.create(user=self.user)
        OauthSession.objects.create(user=self.user)

        response = self.client.delete("/oauth/v1/sessions")

        self.assertEqual(response.status_code, 200)
        mock_revoke.assert_called_once_with("uid_123")
        self.assertEqual(
            OauthSession.objects.filter(
                user=self.user, revoked_at__isnull=True
            ).count(),
            0,
        )

    def test_delete_all_logs_audit_event(self):
        OauthSession.objects.create(user=self.user)

        with patch("apps.sessions.views.services.revoke_refresh_tokens"):
            self.client.delete("/oauth/v1/sessions")

        self.assertEqual(
            OauthAuditLog.objects.filter(event="sessions_revoked_all").count(),
            1,
        )

    def test_delete_all_firebase_failure_logs_and_keeps_sessions(self):
        OauthSession.objects.create(user=self.user)

        with patch(
            "apps.sessions.views.services.revoke_refresh_tokens",
            side_effect=ExternalServiceError("Falha"),
        ):
            response = self.client.delete("/oauth/v1/sessions")

        self.assertGreaterEqual(response.status_code, 500)
        log = OauthAuditLog.objects.get(event="sessions_revoke_all_failed")
        self.assertEqual(log.user, self.user)
        self.assertFalse(OauthAuditLog.objects.filter(event="sessions_revoked_all").exists())
        self.assertEqual(OauthSession.objects.filter(user=self.user, revoked_at__isnull=True).count(), 1)

    def test_denied_without_token(self):
        self.client.credentials()

        response = self.client.get("/oauth/v1/sessions")

        self.assertEqual(response.status_code, 401)


class SessionDetailViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )
        self.other_user = OauthUser.objects.create(
            firebase_uid="uid_other", email="bia@x.com", role="THERAPIST"
        )
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    def test_revokes_own_session(self):
        session = OauthSession.objects.create(user=self.user)

        response = self.client.delete(f"/oauth/v1/sessions/{session.id}")

        self.assertEqual(response.status_code, 200)
        session.refresh_from_db()
        self.assertIsNotNone(session.revoked_at)
        self.assertIn("note", response.data["data"])

    def test_revokes_own_session_logs_audit_event(self):
        session = OauthSession.objects.create(user=self.user)

        self.client.delete(f"/oauth/v1/sessions/{session.id}")

        self.assertEqual(
            OauthAuditLog.objects.filter(event="session_revoked").count(), 1
        )

    def test_cannot_revoke_session_of_another_user(self):
        session = OauthSession.objects.create(user=self.other_user)

        response = self.client.delete(f"/oauth/v1/sessions/{session.id}")

        self.assertEqual(response.status_code, 404)


class SecuritySessionListViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = OauthUser.objects.create(
            firebase_uid="admin_uid", email="admin@x.com", role="ADMIN"
        )
        self.therapist = OauthUser.objects.create(
            firebase_uid="therapist_uid", email="ana@x.com", role="THERAPIST"
        )
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.admin.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    def test_admin_sees_sessions_of_any_user(self):
        OauthSession.objects.create(user=self.admin)
        OauthSession.objects.create(user=self.therapist)

        response = self.client.get("/oauth/v1/security/sessions")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["pagination"]["total"], 2)

    def test_therapist_forbidden(self):
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.therapist.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)

        response = self.client.get("/oauth/v1/security/sessions")

        self.assertEqual(response.status_code, 403)
