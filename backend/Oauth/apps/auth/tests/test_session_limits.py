from unittest.mock import patch

from django.conf import settings
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.auth import services
from apps.auth.models import OauthUser


class SessionLimitTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        captcha_off = patch("apps.auth.captcha.captcha_required", return_value=False)
        captcha_off.start()
        self.addCleanup(captcha_off.stop)
        self.client = APIClient()
        self.user = OauthUser.objects.create(firebase_uid="limits", email="limits@example.com", role="THERAPIST")
        self.tokens = {"idToken": "test-id", "refreshToken": "test-refresh", "firebase_uid": "limits", "expiresIn": 3600}

    @patch("apps.auth.services.login_with_password", side_effect=services.FirebaseAuthError("bad credentials"))
    def test_forwarded_header_cannot_bypass_login_limit(self, login):
        self.assertEqual(settings.REST_FRAMEWORK.get("NUM_PROXIES"), 0)
        codes = [self.client.post("/oauth/v1/login", {"email": "limits@example.com", "password": "invalid"},
            format="json", REMOTE_ADDR="192.0.2.20", HTTP_X_FORWARDED_FOR=f"198.51.100.{i}").status_code for i in range(6)]
        self.assertEqual(codes, [401] * 5 + [429])
        self.assertEqual(login.call_count, 5)

    @patch("apps.auth.services.verify_id_token", return_value={"uid": "limits", "vm_2fa": True})
    @patch("apps.auth.services.login_with_password", side_effect=services.FirebaseAuthError("bad credentials"))
    def test_valid_bearer_cannot_bypass_login_limit(self, login, verify):
        responses = [self.client.post("/oauth/v1/login", {"email": "limits@example.com", "password": "invalid"},
            format="json", HTTP_AUTHORIZATION="Bearer valid-test") for _ in range(6)]
        self.assertEqual([r.status_code for r in responses], [401] * 5 + [429])
        self.assertEqual(login.call_count, 5)

    @patch("apps.auth.services.verify_id_token", return_value={"uid": "limits", "vm_2fa": True})
    def test_valid_bearer_cannot_bypass_forgot_password_limit(self, verify):
        codes = [self.client.post("/oauth/v1/password/forgot", {"email": "nobody@example.com"},
            format="json", HTTP_AUTHORIZATION="Bearer valid-test").status_code for _ in range(6)]
        self.assertEqual(codes, [200] * 5 + [429])

    @patch("apps.auth.services.refresh_id_token")
    @patch("apps.auth.services.verify_id_token")
    def test_refresh_limits_calls_before_firebase_even_with_bearer_and_rotating_headers(self, verify, refresh):
        refresh.return_value = self.tokens
        self.client.cookies["refresh_token"] = "test-refresh"
        responses = [self.client.post("/oauth/v1/refresh", {}, format="json", REMOTE_ADDR="192.0.2.20",
            HTTP_AUTHORIZATION="Bearer expired-test", HTTP_X_FORWARDED_FOR=f"198.51.100.{i}") for i in range(21)]
        self.assertEqual([r.status_code for r in responses], [200] * 20 + [429])
        self.assertEqual(refresh.call_count, 20)
        verify.assert_not_called()
        self.assertIn("Retry-After", responses[-1])

    @override_settings(REFRESH_COOKIE_MAX_AGE=86400)
    @patch("apps.auth.services.refresh_id_token")
    @patch("apps.auth.services.sign_in_after_second_factor")
    @patch("apps.auth.services.verify_login_challenge")
    def test_login_and_refresh_set_persistent_secure_cookie(self, verify_code, sign_in, refresh):
        verify_code.return_value = self.user
        sign_in.return_value = refresh.return_value = self.tokens
        body = {"challengeId": "7d9a3a0e-2f0b-4a53-9d0e-6b8f6f3c1a11", "code": "123456"}
        responses = [self.client.post("/oauth/v1/login/verify", body, format="json"),
                     self.client.post("/oauth/v1/refresh", {}, format="json")]
        for response in responses:
            self.assertEqual(response.status_code, 200)
            cookie = response.cookies["refresh_token"]
            self.assertEqual(cookie["max-age"], 86400)
            self.assertTrue(cookie["expires"])
            self.assertTrue(cookie["httponly"])
            self.assertTrue(cookie["secure"])
            self.assertEqual((cookie["samesite"], cookie["path"]), ("Lax", "/oauth/v1/refresh"))
            self.assertNotIn("refreshToken", response.data["data"])
