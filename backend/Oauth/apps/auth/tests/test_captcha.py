import re
from datetime import timedelta
from unittest.mock import MagicMock, patch

import requests
from django.conf import settings
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit.models import OauthAuditLog
from apps.auth.models import OauthUser

LOGIN = "/oauth/v1/login"
FORGOT = "/oauth/v1/password/forgot"
IP = "192.0.2.10"


class CaptchaTestCase(TestCase):
    """Fronteiras externas simuladas: Firebase e Turnstile (requests.post) e Resend."""

    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.user = OauthUser.objects.create(firebase_uid="uid-1", email="ana@x.com", role="THERAPIST")
        self.turnstile_accepts = True
        self.password_checks = 0
        self.turnstile_calls = []
        self.send = self._patch("resend.Emails.send")
        self._patch("requests.post", side_effect=self._external)
        self._patch("apps.auth.services.get_firebase_app")
        self._patch("firebase_admin.auth.generate_password_reset_link", return_value="https://x.test/reset?oobCode=1")

    def _patch(self, target, **kwargs):
        patcher = patch(target, **kwargs)
        self.addCleanup(patcher.stop)
        return patcher.start()

    def _external(self, url, **kwargs):
        response = MagicMock(status_code=200)
        if "turnstile" in url:
            self.turnstile_calls.append(kwargs)
            response.json.return_value = {"success": self.turnstile_accepts}
        else:
            self.password_checks += 1
            response.json.return_value = {
                "idToken": "t", "refreshToken": "r", "expiresIn": "3600", "localId": "uid-1",
            }
        return response

    def _login(self, email="ana@x.com", token=None, ip=IP, **extra):
        body = {"email": email, "password": "senha123"}
        if token:
            body["captchaToken"] = token
        return self.client.post(LOGIN, body, format="json", REMOTE_ADDR=ip, **extra)

    def _event(self, event, ip=IP, user=None, minutes_ago=0, **metadata):
        entry = OauthAuditLog.objects.create(event=event, ip_address=ip, user=user, metadata=metadata)
        OauthAuditLog.objects.filter(pk=entry.pk).update(created_at=timezone.now() - timedelta(minutes=minutes_ago))


class LoginCaptchaTests(CaptchaTestCase):
    def test_unknown_ip_requires_captcha_before_checking_the_password(self):
        response = self._login()

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["captchaSiteKey"], settings.TURNSTILE_SITE_KEY)
        self.assertEqual(self.password_checks, 0)
        self.send.assert_not_called()

    @override_settings(LOGIN_SECOND_FACTOR=True)
    def test_accepted_captcha_lets_the_password_step_run(self):
        response = self._login(token="solved")

        self.assertEqual(response.status_code, 200)
        self.assertIn("challengeId", response.data["data"])
        self.assertEqual(
            self.turnstile_calls[0]["data"],
            {"secret": settings.TURNSTILE_SECRET_KEY, "response": "solved", "remoteip": IP},
        )
        self.assertTrue(self.turnstile_calls[0]["timeout"])

    def test_refused_captcha_blocks_and_is_audited(self):
        self.turnstile_accepts = False

        response = self._login(token="forged")

        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.password_checks, 0)
        self.assertTrue(OauthAuditLog.objects.filter(event="captcha_failed", ip_address=IP).exists())

    def test_turnstile_unreachable_is_an_explicit_error(self):
        def only_turnstile_is_down(url, **kwargs):
            if "turnstile" in url:
                raise requests.ConnectionError("down")
            return self._external(url, **kwargs)

        with patch("requests.post", side_effect=only_turnstile_is_down):
            response = self._login(token="solved")

        self.assertEqual(response.status_code, 502)
        self.assertEqual(self.password_checks, 0)
        self.send.assert_not_called()

    def test_ip_that_already_logged_in_needs_no_captcha(self):
        self._event("login", user=self.user, minutes_ago=60 * 24 * 30)

        self.assertEqual(self._login().status_code, 200)
        self.assertEqual(self.turnstile_calls, [])

    def test_resending_the_code_needs_no_second_captcha_while_the_code_is_valid(self):
        first = self._login(token="solved")

        second = self._login()

        self.assertEqual((first.status_code, second.status_code), (200, 200))
        self.assertEqual(len(self.turnstile_calls), 1)

    def test_old_code_from_this_ip_does_not_make_it_known(self):
        self._event("login_code_sent", user=self.user, minutes_ago=11)

        self.assertEqual(self._login().status_code, 403)

    def test_three_recent_failures_bring_the_captcha_back(self):
        cases = {
            "do mesmo IP": {"event": "login_failed", "email": "outra@x.com"},
            "no mesmo e-mail": {"event": "login_failed", "ip": "198.51.100.7", "email": "ANA@x.com"},
            "no código": {"event": "login_code_failed", "ip": "198.51.100.7", "user": self.user},
        }
        for label, event in cases.items():
            with self.subTest(label):
                cache.clear()
                OauthAuditLog.objects.all().delete()
                self._event("login", user=self.user, minutes_ago=600)
                for _ in range(2):
                    self._event(**event)
                self.assertEqual(self._login().status_code, 200)
                self._event(**event)
                self.assertEqual(self._login().status_code, 403)

    def test_old_failures_are_forgotten(self):
        self._event("login", user=self.user, minutes_ago=600)
        for _ in range(3):
            self._event("login_failed", minutes_ago=16, email="ana@x.com")

        self.assertEqual(self._login().status_code, 200)

    def test_client_ip_behind_a_proxy_comes_from_the_trusted_header(self):
        self._event("login", ip="203.0.113.5", user=self.user, minutes_ago=600)
        behind_proxy = {**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}

        with override_settings(REST_FRAMEWORK=behind_proxy):
            response = self._login(ip="10.0.0.1", HTTP_X_FORWARDED_FOR="1.2.3.4, 203.0.113.5")

        self.assertEqual(response.status_code, 200)


class ForgotPasswordCaptchaTests(CaptchaTestCase):
    def _forgot(self, email, token=None):
        body = {"email": email, **({"captchaToken": token} if token else {})}
        return self.client.post(FORGOT, body, format="json", REMOTE_ADDR=IP)

    def _as(self, role):
        OauthUser.objects.create(firebase_uid="uid-req", email="req@x.com", role=role)
        self._patch("firebase_admin.auth.verify_id_token", return_value={"uid": "uid-req", "vm_2fa": True})
        self.client.credentials(HTTP_AUTHORIZATION="Bearer some-token")

    def test_answer_does_not_reveal_whether_the_account_exists(self):
        answers = [self._forgot(email) for email in ("ana@x.com", "ninguem@x.com")]

        self.assertEqual([a.status_code for a in answers], [403, 403])
        self.assertEqual(
            *[re.sub(r'"request_id":"[^"]+"', "", a.content.decode()) for a in answers]
        )
        self.send.assert_not_called()

    def test_accepted_captcha_sends_the_link(self):
        response = self._forgot("ana@x.com", token="solved")

        self.assertEqual(response.status_code, 200)
        self.send.assert_called_once()

    def test_admin_sends_access_links_without_captcha(self):
        self._as("ADMIN")

        self.assertEqual(self._forgot("ana@x.com").status_code, 200)
        self.send.assert_called_once()

    def test_logged_in_therapist_still_gets_the_captcha(self):
        self._as("THERAPIST")

        self.assertEqual(self._forgot("ana@x.com").status_code, 403)
        self.send.assert_not_called()
