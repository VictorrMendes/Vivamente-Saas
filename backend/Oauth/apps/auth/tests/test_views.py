import re
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.audit.models import OauthAuditLog
from apps.auth import services
from apps.auth.models import OauthUser
from apps.sessions.models import OauthSession
from core.exceptions import ExternalServiceError


class RegisterViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = OauthUser.objects.create(
            firebase_uid="admin_uid", email="admin@x.com", role="ADMIN"
        )
        self.therapist = OauthUser.objects.create(
            firebase_uid="therapist_uid", email="ana@x.com", role="THERAPIST"
        )
        sync_patcher = patch("apps.auth.back_sync.enqueue_identity_event")
        self.mock_enqueue_identity_event = sync_patcher.start()
        self.addCleanup(sync_patcher.stop)

    def _authenticate_as(self, user):
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    @patch("apps.auth.services.create_user")
    def test_admin_can_register_user(self, mock_create_user):
        self._authenticate_as(self.admin)
        mock_create_user.return_value = OauthUser(
            firebase_uid="new_uid", email="nova@x.com", role="THERAPIST"
        )

        response = self.client.post(
            "/oauth/v1/register",
            {"email": "nova@x.com", "password": "senha123", "role": "THERAPIST"},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["data"]["email"], "nova@x.com")

    def test_therapist_cannot_register_user(self):
        self._authenticate_as(self.therapist)

        response = self.client.post(
            "/oauth/v1/register",
            {"email": "nova@x.com", "password": "senha123", "role": "THERAPIST"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_register_without_token_returns_401(self):
        response = self.client.post(
            "/oauth/v1/register",
            {"email": "nova@x.com", "password": "senha123", "role": "THERAPIST"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)


class LoginViewTests(TestCase):
    def setUp(self):
        captcha_off = patch("apps.auth.captcha.captcha_required", return_value=False)
        captcha_off.start()
        self.addCleanup(captcha_off.stop)
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )

    @override_settings(LOGIN_SECOND_FACTOR=True)
    @patch("apps.auth.services.sign_in_after_second_factor")
    @patch("resend.Emails.send")
    @patch("apps.auth.services.login_with_password")
    def test_successful_login_creates_session_and_audit_log(self, mock_login, send, sign_in):
        mock_login.return_value = {
            "idToken": "id-token",
            "refreshToken": "refresh-token",
            "expiresIn": 3600,
            "firebase_uid": "uid_123",
        }

        sign_in.return_value = {"idToken": "id-token", "refreshToken": "refresh-token", "expiresIn": 3600}
        challenge = self.client.post(
            "/oauth/v1/login",
            {"email": "ana@x.com", "password": "senha123"},
            format="json",
        ).data["data"]["challengeId"]
        code = re.search(r"<strong>(\d{6})</strong>", send.call_args.args[0]["html"]).group(1)

        response = self.client.post(
            "/oauth/v1/login/verify", {"challengeId": challenge, "code": code}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["user"]["role"], "THERAPIST")
        self.assertNotIn("refreshToken", response.data["data"])
        cookie = response.cookies["refresh_token"]
        self.assertEqual(cookie.value, "refresh-token")
        self.assertTrue(cookie["httponly"])
        self.assertEqual(cookie["path"], "/oauth/v1/refresh")
        self.assertEqual(OauthSession.objects.count(), 1)
        self.assertEqual(OauthAuditLog.objects.filter(event="login").count(), 1)

    @patch("apps.auth.services.login_with_password")
    def test_wrong_password_returns_401_and_logs_failure(self, mock_login):
        mock_login.side_effect = services.FirebaseAuthError(
            "E-mail ou senha incorretos."
        )

        response = self.client.post(
            "/oauth/v1/login",
            {"email": "ana@x.com", "password": "errada"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            OauthAuditLog.objects.filter(event="login_failed").count(), 1
        )

    @patch("apps.auth.services.login_with_password")
    def test_deactivated_user_cannot_login(self, mock_login):
        self.user.active = False
        self.user.save(update_fields=["active"])
        mock_login.return_value = {
            "idToken": "id-token",
            "refreshToken": "refresh-token",
            "expiresIn": 3600,
            "firebase_uid": "uid_123",
        }

        response = self.client.post(
            "/oauth/v1/login",
            {"email": "ana@x.com", "password": "senha123"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)

    @patch("apps.auth.services.login_with_password")
    def test_firebase_user_without_local_mirror_returns_401_and_logs_audit(
        self, mock_login
    ):
        mock_login.return_value = {
            "idToken": "id-token",
            "refreshToken": "refresh-token",
            "expiresIn": 3600,
            "firebase_uid": "uid_orfao_no_firebase",
        }

        response = self.client.post(
            "/oauth/v1/login",
            {"email": "orfao@x.com", "password": "senha123"},
            format="json",
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(
            OauthAuditLog.objects.filter(event="login_failed").count(), 1
        )


class MeViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )

    def _authenticate(self):
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    def test_returns_current_user(self):
        self._authenticate()

        response = self.client.get("/oauth/v1/me")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["email"], "ana@x.com")

    def test_denied_without_token(self):
        response = self.client.get("/oauth/v1/me")

        self.assertEqual(response.status_code, 401)


class LogoutViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    def test_logout_logs_audit_event_and_clears_refresh_cookie(self):
        response = self.client.post("/oauth/v1/logout", {}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(OauthAuditLog.objects.filter(event="logout").count(), 1)
        cookie = response.cookies["refresh_token"]
        self.assertEqual(cookie.value, "")
        self.assertEqual(cookie["max-age"], 0)

    @patch("apps.auth.services.revoke_refresh_tokens")
    def test_logout_all_devices_revokes_tokens(self, mock_revoke):
        response = self.client.post(
            "/oauth/v1/logout", {"allDevices": True}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        mock_revoke.assert_called_once_with("uid_123")

    @patch("apps.auth.services.verify_id_token", side_effect=services.FirebaseAuthError("Token expirado."))
    def test_expired_token_still_clears_cookie_without_authenticating_user(self, mock_verify):
        response = self.client.post("/oauth/v1/logout", {}, format="json")
        self.assertEqual(response.status_code, 200)
        cookie = response.cookies["refresh_token"]
        self.assertEqual((cookie.value, cookie["max-age"], cookie["path"]), ("", 0, "/oauth/v1/refresh"))
        self.assertIsNone(OauthAuditLog.objects.get(event="logout").user_id)
        self.assertEqual(self.client.get("/oauth/v1/me").status_code, 401)

    def test_logout_without_bearer_clears_cookie(self):
        self.client.credentials()
        response = self.client.post("/oauth/v1/logout", {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.cookies["refresh_token"]["max-age"], 0)

    @patch("apps.auth.services.revoke_refresh_tokens")
    @patch("apps.auth.services.verify_id_token", side_effect=services.FirebaseAuthError("Token expirado."))
    def test_expired_token_cannot_revoke_other_devices(self, mock_verify, mock_revoke):
        response = self.client.post("/oauth/v1/logout", {"allDevices": True}, format="json")
        self.assertEqual(response.status_code, 401)
        mock_revoke.assert_not_called()
        self.assertEqual(response.cookies["refresh_token"]["max-age"], 0)

    @patch("apps.auth.services.revoke_refresh_tokens", side_effect=ExternalServiceError("Indisponível"))
    def test_revocation_failure_still_clears_local_cookie(self, mock_revoke):
        response = self.client.post("/oauth/v1/logout", {"allDevices": True}, format="json")
        self.assertEqual(response.status_code, 502)
        self.assertEqual(response.cookies["refresh_token"]["max-age"], 0)


class RefreshViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )

    def _post_refresh(self, cookie_value="old-refresh"):
        if cookie_value is not None:
            self.client.cookies["refresh_token"] = cookie_value
        return self.client.post("/oauth/v1/refresh", {}, format="json")

    @patch("apps.auth.services.refresh_id_token")
    def test_returns_new_id_token_and_reemits_rotated_cookie(self, mock_refresh):
        mock_refresh.return_value = {
            "idToken": "new-id-token",
            "refreshToken": "rotated-refresh",
            "expiresIn": 3600,
            "firebase_uid": "uid_123",
        }

        response = self._post_refresh()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["idToken"], "new-id-token")
        self.assertNotIn("firebase_uid", response.data["data"])
        self.assertNotIn("refreshToken", response.data["data"])
        cookie = response.cookies["refresh_token"]
        self.assertEqual(cookie.value, "rotated-refresh")
        self.assertTrue(cookie["httponly"])
        mock_refresh.assert_called_once_with("old-refresh")

    def test_missing_cookie_returns_401(self):
        response = self._post_refresh(cookie_value=None)

        self.assertEqual(response.status_code, 401)

    @patch("apps.auth.services.refresh_id_token")
    def test_invalid_refresh_token_returns_401(self, mock_refresh):
        mock_refresh.side_effect = services.FirebaseAuthError(
            "Refresh token invalido."
        )

        response = self._post_refresh(cookie_value="bad")

        self.assertEqual(response.status_code, 401)

    @patch("apps.auth.services.refresh_id_token")
    def test_deactivated_user_cannot_refresh(self, mock_refresh):
        self.user.active = False
        self.user.save(update_fields=["active"])
        mock_refresh.return_value = {
            "idToken": "new-id-token",
            "refreshToken": "rotated-refresh",
            "expiresIn": 3600,
            "firebase_uid": "uid_123",
        }

        response = self._post_refresh()

        self.assertEqual(response.status_code, 401)

    @patch("apps.auth.services.refresh_id_token")
    def test_removed_user_cannot_refresh(self, mock_refresh):
        mock_refresh.return_value = {
            "idToken": "new-id-token",
            "refreshToken": "rotated-refresh",
            "expiresIn": 3600,
            "firebase_uid": "uid_does_not_exist_locally",
        }

        response = self._post_refresh()

        self.assertEqual(response.status_code, 401)


class LoginThrottleTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        cache.clear()

    def tearDown(self):
        cache.clear()

    @patch("apps.auth.services.login_with_password")
    def test_sixth_login_attempt_in_a_minute_is_throttled(self, mock_login):
        mock_login.side_effect = services.FirebaseAuthError("bad creds")

        for _ in range(5):
            self.client.post(
                "/oauth/v1/login",
                {"email": "a@x.com", "password": "x"},
                format="json",
            )

        response = self.client.post(
            "/oauth/v1/login", {"email": "a@x.com", "password": "x"}, format="json"
        )

        self.assertEqual(response.status_code, 429)
        self.assertIn("Retry-After", response)


class EmailVerifyViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )

    @patch("apps.auth.services.confirm_email_verification")
    def test_confirms_verification_and_logs_audit(self, mock_confirm):
        mock_confirm.return_value = "ana@x.com"

        response = self.client.post(
            "/oauth/v1/email/verify", {"oobCode": "oob-code"}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            OauthAuditLog.objects.filter(event="email_verified").count(), 1
        )

    @patch("apps.auth.services.confirm_email_verification")
    def test_invalid_code_returns_400(self, mock_confirm):
        mock_confirm.side_effect = services.FirebaseAuthError("codigo invalido")

        response = self.client.post(
            "/oauth/v1/email/verify", {"oobCode": "bad-code"}, format="json"
        )

        self.assertEqual(response.status_code, 400)


class EmailResendViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    @patch("apps.auth.emails.send_verification_email")
    @patch("apps.auth.services.generate_email_verification_link")
    def test_generates_link_and_sends_email(self, mock_generate, mock_send):
        mock_generate.return_value = "https://link/verify"

        response = self.client.post("/oauth/v1/email/resend", {}, format="json")

        self.assertEqual(response.status_code, 200)
        mock_send.assert_called_once_with("ana@x.com", "https://link/verify")

    def test_denied_without_token(self):
        self.client.credentials()

        response = self.client.post("/oauth/v1/email/resend", {}, format="json")

        self.assertEqual(response.status_code, 401)


class PasswordForgotViewTests(TestCase):
    def setUp(self):
        captcha_off = patch("apps.auth.captcha.captcha_required", return_value=False)
        captcha_off.start()
        self.addCleanup(captcha_off.stop)
        self.client = APIClient()
        cache.clear()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )

    def tearDown(self):
        cache.clear()

    @patch("apps.auth.emails.send_password_reset_email")
    @patch("apps.auth.services.generate_password_reset_link")
    def test_existing_email_sends_reset_link(self, mock_generate, mock_send):
        mock_generate.return_value = "https://link/reset"

        response = self.client.post(
            "/oauth/v1/password/forgot", {"email": "ana@x.com"}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        mock_send.assert_called_once_with("ana@x.com", "https://link/reset")

    @patch("apps.auth.emails.send_password_reset_email")
    @patch("apps.auth.services.generate_password_reset_link")
    def test_unknown_email_still_returns_success_without_sending(
        self, mock_generate, mock_send
    ):
        response = self.client.post(
            "/oauth/v1/password/forgot",
            {"email": "desconhecido@x.com"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        mock_send.assert_not_called()
        mock_generate.assert_not_called()


class PasswordResetViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )

    @patch("apps.auth.services.confirm_password_reset")
    def test_resets_password_and_logs_audit(self, mock_confirm):
        mock_confirm.return_value = "ana@x.com"

        response = self.client.post(
            "/oauth/v1/password/reset",
            {"token": "oob-code", "newPassword": "novaSenha123"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            OauthAuditLog.objects.filter(event="password_reset").count(), 1
        )

    @patch("apps.auth.services.confirm_password_reset")
    def test_invalid_token_returns_400(self, mock_confirm):
        mock_confirm.side_effect = services.FirebaseAuthError("codigo invalido")

        response = self.client.post(
            "/oauth/v1/password/reset",
            {"token": "bad-code", "newPassword": "novaSenha123"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)


class UserListViewTests(TestCase):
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

        sync_patcher = patch("apps.auth.back_sync.enqueue_identity_event")
        sync_patcher.start()
        self.addCleanup(sync_patcher.stop)

    def test_lists_users_paginated(self):
        response = self.client.get("/oauth/v1/users")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["pagination"]["total"], 2)
        self.assertEqual(response.data["pagination"]["per_page"], 20)

    @patch("apps.auth.services.create_user")
    def test_creates_user(self, mock_create_user):
        mock_create_user.return_value = OauthUser(
            firebase_uid="new_uid", email="nova@x.com", role="THERAPIST"
        )

        response = self.client.post(
            "/oauth/v1/users",
            {"email": "nova@x.com", "password": "senha123", "role": "THERAPIST"},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["data"]["id"], "new_uid")


class UserDetailViewTests(TestCase):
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

        sync_patcher = patch("apps.auth.back_sync.enqueue_identity_event")
        sync_patcher.start()
        self.addCleanup(sync_patcher.stop)

    def test_retrieves_user_detail(self):
        response = self.client.get(f"/oauth/v1/users/{self.therapist.firebase_uid}")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["email"], "ana@x.com")

    @patch("apps.auth.services.revoke_refresh_tokens")
    @patch("apps.auth.services.set_user_disabled")
    def test_deactivates_user(self, mock_set_disabled, mock_revoke):
        response = self.client.patch(
            f"/oauth/v1/users/{self.therapist.firebase_uid}",
            {"active": False},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.therapist.refresh_from_db()
        self.assertFalse(self.therapist.active)

    @patch("apps.auth.services.revoke_refresh_tokens")
    @patch("apps.auth.services.set_user_disabled")
    def test_deactivating_disables_and_revokes_on_firebase(
        self, mock_set_disabled, mock_revoke
    ):
        self.client.patch(
            f"/oauth/v1/users/{self.therapist.firebase_uid}",
            {"active": False},
            format="json",
        )

        mock_set_disabled.assert_called_once_with(
            "therapist_uid", disabled=True
        )
        mock_revoke.assert_called_once_with("therapist_uid")

    @patch("apps.auth.services.revoke_refresh_tokens")
    @patch("apps.auth.services.set_user_disabled")
    def test_reactivating_enables_on_firebase_without_revoking(
        self, mock_set_disabled, mock_revoke
    ):
        self.therapist.active = False
        self.therapist.save(update_fields=["active"])

        self.client.patch(
            f"/oauth/v1/users/{self.therapist.firebase_uid}",
            {"active": True},
            format="json",
        )

        mock_set_disabled.assert_called_once_with(
            "therapist_uid", disabled=False
        )
        mock_revoke.assert_not_called()

    @patch("apps.auth.services.set_user_disabled")
    def test_active_change_failure_logs_audit_and_reraises(
        self, mock_set_disabled
    ):
        mock_set_disabled.side_effect = ExternalServiceError("Firebase fora do ar")

        response = self.client.patch(
            f"/oauth/v1/users/{self.therapist.firebase_uid}",
            {"active": False},
            format="json",
        )

        self.assertEqual(response.status_code, 502)
        self.assertEqual(
            OauthAuditLog.objects.filter(
                event="user_active_change_failed"
            ).count(),
            1,
        )
        self.therapist.refresh_from_db()
        self.assertTrue(self.therapist.active)

    @patch("apps.auth.services.revoke_refresh_tokens")
    @patch("apps.auth.services.set_user_disabled")
    def test_deactivates_user_logs_audit_event(
        self, mock_set_disabled, mock_revoke
    ):
        self.client.patch(
            f"/oauth/v1/users/{self.therapist.firebase_uid}",
            {"active": False},
            format="json",
        )

        self.assertEqual(
            OauthAuditLog.objects.filter(event="user_deactivated").count(), 1
        )

    @patch("apps.auth.services.delete_user")
    def test_deletes_user(self, mock_delete):
        response = self.client.delete(
            f"/oauth/v1/users/{self.therapist.firebase_uid}"
        )

        self.assertEqual(response.status_code, 204)
        mock_delete.assert_called_once_with("therapist_uid")
        self.assertEqual(
            OauthUser.objects.filter(firebase_uid="therapist_uid").count(), 0
        )

    def test_deletes_user_logs_audit_event(self):
        with patch("apps.auth.services.delete_user"):
            self.client.delete(
                f"/oauth/v1/users/{self.therapist.firebase_uid}"
            )

        self.assertEqual(
            OauthAuditLog.objects.filter(event="user_deleted").count(), 1
        )

    def test_unknown_user_returns_404(self):
        response = self.client.get("/oauth/v1/users/does-not-exist")

        self.assertEqual(response.status_code, 404)


class RoleListViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    def test_lists_available_roles(self):
        response = self.client.get("/oauth/v1/roles")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"], ["ADMIN", "THERAPIST"])


class UserRoleUpdateViewTests(TestCase):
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

        sync_patcher = patch("apps.auth.back_sync.enqueue_identity_event")
        sync_patcher.start()
        self.addCleanup(sync_patcher.stop)

    @patch("apps.auth.services.set_user_role")
    def test_updates_role_and_logs_audit(self, mock_set_role):
        response = self.client.patch(
            f"/oauth/v1/users/{self.therapist.firebase_uid}/role",
            {"role": "ADMIN"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        mock_set_role.assert_called_once_with("therapist_uid", "ADMIN")
        self.therapist.refresh_from_db()
        self.assertEqual(self.therapist.role, "ADMIN")
        self.assertEqual(
            OauthAuditLog.objects.filter(event="role_changed").count(), 1
        )

    def test_rejects_invalid_role(self):
        response = self.client.patch(
            f"/oauth/v1/users/{self.therapist.firebase_uid}/role",
            {"role": "SUPERADMIN"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)


class TokenRevokeViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )
        patcher = patch(
            "apps.auth.services.verify_id_token",
            return_value={"uid": self.user.firebase_uid, "vm_2fa": True},
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")

    @patch("apps.auth.services.revoke_refresh_tokens")
    def test_revokes_current_user_tokens(self, mock_revoke):
        response = self.client.post("/oauth/v1/tokens/revoke", {}, format="json")

        self.assertEqual(response.status_code, 200)
        mock_revoke.assert_called_once_with("uid_123")
