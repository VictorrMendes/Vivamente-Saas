import re
from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed, Throttled

from apps.audit.models import OauthAuditLog
from apps.auth import services
from apps.auth.emails import EmailDeliveryError
from apps.auth.models import LoginChallenge, OauthUser


class LoginChallengeTests(TestCase):
    """Segunda etapa do login: um código por e-mail, curto, de uso único."""

    def setUp(self):
        self.user = OauthUser.objects.create(firebase_uid="uid-1", email="ana@x.com", role="THERAPIST")
        patcher = patch("resend.Emails.send")
        self.send = patcher.start()
        self.addCleanup(patcher.stop)

    def _start(self):
        challenge = services.start_login_challenge(self.user)
        code = re.search(r"<strong>(\d{6})</strong>", self.send.call_args.args[0]["html"]).group(1)
        return challenge.token, code

    def _assert_refused(self, token, code):
        with self.assertRaises(AuthenticationFailed):
            services.verify_login_challenge(token, code)

    def test_code_goes_to_the_account_email_and_only_its_hash_is_stored(self):
        _, code = self._start()

        self.assertEqual(self.send.call_args.args[0]["to"], ["ana@x.com"])
        self.assertNotIn(code, LoginChallenge.objects.get().code_hash)
        self.assertNotIn(code, str(list(OauthAuditLog.objects.values_list("metadata", flat=True))))

    def test_right_code_identifies_the_user_only_once(self):
        token, code = self._start()

        self.assertEqual(services.verify_login_challenge(token, code), self.user)
        self._assert_refused(token, code)

    def test_fifth_wrong_attempt_kills_the_code(self):
        token, code = self._start()
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(5):
            self._assert_refused(token, wrong)

        self._assert_refused(token, code)
        self.assertEqual(OauthAuditLog.objects.filter(event="login_code_failed").count(), 5)

    def test_expired_code_is_refused(self):
        token, code = self._start()
        LoginChallenge.objects.update(expires_at=timezone.now() - timedelta(seconds=1))

        self._assert_refused(token, code)

    def test_asking_again_invalidates_the_previous_code(self):
        old_token, old_code = self._start()
        token, code = self._start()

        self._assert_refused(old_token, old_code)
        self.assertEqual(services.verify_login_challenge(token, code), self.user)

    def test_unknown_challenge_is_refused(self):
        self._assert_refused(uuid4(), "123456")

    def test_account_disabled_after_the_password_step_is_refused(self):
        token, code = self._start()
        OauthUser.objects.update(active=False)

        self._assert_refused(token, code)

    def test_sixth_code_in_ten_minutes_is_not_sent(self):
        for _ in range(5):
            self._start()

        with self.assertRaises(Throttled):
            services.start_login_challenge(self.user)
        self.assertEqual(self.send.call_count, 5)

    def test_email_failure_is_reported_and_audited(self):
        self.send.side_effect = RuntimeError("resend fora do ar")

        with self.assertRaises(EmailDeliveryError):
            services.start_login_challenge(self.user)
        self.assertTrue(OauthAuditLog.objects.filter(event="login_code_send_failed").exists())
        self.assertFalse(OauthAuditLog.objects.filter(event="login_code_sent").exists())
