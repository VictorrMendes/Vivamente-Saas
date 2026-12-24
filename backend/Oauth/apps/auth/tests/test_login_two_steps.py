import re
from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.audit.models import OauthAuditLog
from apps.auth.models import OauthUser
from apps.sessions.models import OauthSession

LOGIN = "/oauth/v1/login"
VERIFY = "/oauth/v1/login/verify"


def _google(url, **kwargs):
    """Fronteira externa: as duas chamadas REST ao Firebase."""
    response = MagicMock(status_code=200)
    if "signInWithPassword" in url:
        response.json.return_value = {
            "idToken": "password-only-token", "refreshToken": "password-only-refresh",
            "expiresIn": "3600", "localId": "uid-1",
        }
    else:
        response.json.return_value = {"idToken": "id-2fa", "refreshToken": "refresh-2fa", "expiresIn": "3600"}
    return response


@override_settings(LOGIN_SECOND_FACTOR=True)
class TwoStepLoginTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.user = OauthUser.objects.create(firebase_uid="uid-1", email="ana@x.com", role="THERAPIST")
        self.send = self._patch("resend.Emails.send")
        self.post = self._patch("requests.post", side_effect=_google)
        self.mint = self._patch("firebase_admin.auth.create_custom_token", return_value=b"custom-token")
        self._patch("apps.auth.services.get_firebase_app")
        self._patch("apps.auth.captcha.captcha_required", return_value=False)  # ver test_captcha.py

    def _patch(self, target, **kwargs):
        patcher = patch(target, **kwargs)
        self.addCleanup(patcher.stop)
        return patcher.start()

    def _password_step(self):
        response = self.client.post(LOGIN, {"email": "ana@x.com", "password": "senha123"}, format="json")
        code = re.search(r"<strong>(\d{6})</strong>", self.send.call_args.args[0]["html"]).group(1)
        return response, code

    def _code_step(self, challenge_id, code):
        return self.client.post(VERIFY, {"challengeId": challenge_id, "code": code}, format="json")

    def test_password_alone_gives_no_token_cookie_or_session(self):
        response, _ = self._password_step()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data["data"]), {"challengeId", "expiresIn"})
        self.assertNotIn("password-only", response.content.decode())
        self.assertNotIn("refresh_token", response.cookies)
        self.assertFalse(OauthSession.objects.exists())

    def test_right_code_opens_a_session_marked_as_second_factor(self):
        first, code = self._password_step()

        response = self._code_step(first.data["data"]["challengeId"], code)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["idToken"], "id-2fa")
        self.assertEqual(response.data["data"]["user"], {"id": "uid-1", "email": "ana@x.com", "role": "THERAPIST"})
        self.assertEqual(response.cookies["refresh_token"].value, "refresh-2fa")
        self.mint.assert_called_once_with("uid-1", {"vm_2fa": True})
        self.assertEqual(self.post.call_args.kwargs["json"], {"token": "custom-token", "returnSecureToken": True})
        self.assertEqual(OauthSession.objects.count(), 1)
        self.assertEqual(OauthAuditLog.objects.filter(event="login").count(), 1)

    def test_wrong_code_is_refused_without_a_session(self):
        first, code = self._password_step()

        response = self._code_step(first.data["data"]["challengeId"], "000000" if code != "000000" else "111111")

        self.assertEqual(response.status_code, 401)
        self.assertNotIn("refresh_token", response.cookies)
        self.assertFalse(OauthSession.objects.exists())
        self.mint.assert_not_called()

    def test_malformed_body_is_rejected(self):
        for body in ({"challengeId": "nao-e-uuid", "code": "123456"},
                     {"challengeId": "7d9a3a0e-2f0b-4a53-9d0e-6b8f6f3c1a11", "code": "12ab56"},
                     {}):
            with self.subTest(body=body):
                self.assertEqual(self.client.post(VERIFY, body, format="json").status_code, 400)

    def test_firebase_refusing_the_exchange_is_reported_and_audited(self):
        first, code = self._password_step()
        self.post.side_effect = None
        self.post.return_value = MagicMock(status_code=400)

        response = self._code_step(first.data["data"]["challengeId"], code)

        self.assertEqual(response.status_code, 502)
        self.assertFalse(OauthSession.objects.exists())
        self.assertTrue(OauthAuditLog.objects.filter(event="login_session_failed").exists())

    def test_api_accepts_only_tokens_from_the_two_step_session(self):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer some-token")
        verify = self._patch("firebase_admin.auth.verify_id_token", return_value={"uid": "uid-1"})

        self.assertEqual(self.client.get("/oauth/v1/me").status_code, 401)

        verify.return_value = {"uid": "uid-1", "vm_2fa": True}
        self.assertEqual(self.client.get("/oauth/v1/me").status_code, 200)

    def test_code_attempts_are_limited_per_ip(self):
        statuses = [self._code_step("7d9a3a0e-2f0b-4a53-9d0e-6b8f6f3c1a11", "123456").status_code
                    for _ in range(11)]

        self.assertEqual(statuses, [401] * 10 + [429])


@override_settings(LOGIN_SECOND_FACTOR=False)
class LoginWithoutSecondFactorTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.user = OauthUser.objects.create(firebase_uid="uid-1", email="ana@x.com", role="THERAPIST")
        for target, kwargs in (
            ("resend.Emails.send", {}),
            ("requests.post", {"side_effect": _google}),
            ("apps.auth.services.get_firebase_app", {}),
            ("apps.auth.captcha.captcha_required", {"return_value": False}),
        ):
            patcher = patch(target, **kwargs)
            setattr(self, target.rsplit(".", 1)[-1], patcher.start())
            self.addCleanup(patcher.stop)

    def test_password_opens_the_session_without_sending_a_code(self):
        response = self.client.post(LOGIN, {"email": "ana@x.com", "password": "senha123"}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"]["idToken"], "password-only-token")
        self.assertEqual(response.data["data"]["user"], {"id": "uid-1", "email": "ana@x.com", "role": "THERAPIST"})
        self.assertEqual(response.cookies["refresh_token"].value, "password-only-refresh")
        self.assertEqual(OauthSession.objects.count(), 1)
        self.assertTrue(OauthAuditLog.objects.filter(event="login", user=self.user).exists())
        self.send.assert_not_called()

    def test_token_from_password_only_is_accepted(self):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer password-only-token")

        with patch("apps.auth.services.verify_id_token", return_value={"uid": "uid-1"}):
            self.assertEqual(self.client.get("/oauth/v1/me").status_code, 200)
