from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.test import APIRequestFactory

from apps.auth import services
from apps.auth.authentication import FirebaseTokenAuthentication
from apps.auth.models import OauthUser


class FirebaseTokenAuthenticationTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.authenticator = FirebaseTokenAuthentication()
        self.user = OauthUser.objects.create(
            firebase_uid="uid_123", email="ana@x.com", role="THERAPIST"
        )

    def test_returns_none_without_authorization_header(self):
        request = self.factory.get("/oauth/v1/me")

        self.assertIsNone(self.authenticator.authenticate(request))

    @patch("apps.auth.services.verify_id_token")
    def test_authenticates_valid_token(self, mock_verify):
        mock_verify.return_value = {"uid": "uid_123", "vm_2fa": True}
        request = self.factory.get(
            "/oauth/v1/me", HTTP_AUTHORIZATION="Bearer good-token"
        )

        user, claims = self.authenticator.authenticate(request)

        self.assertEqual(user, self.user)
        self.assertEqual(claims["uid"], "uid_123")

    @override_settings(LOGIN_SECOND_FACTOR=True)
    @patch("apps.auth.services.verify_id_token")
    def test_rejects_token_without_second_factor(self, mock_verify):
        request = self.factory.get("/oauth/v1/me", HTTP_AUTHORIZATION="Bearer password-only")

        for claims in ({}, {"vm_2fa": False}, {"vm_2fa": "true"}):
            mock_verify.return_value = {"uid": "uid_123", **claims}
            with self.subTest(claims=claims), self.assertRaisesMessage(AuthenticationFailed, "segunda etapa"):
                self.authenticator.authenticate(request)

    @patch("apps.auth.services.verify_id_token")
    def test_rejects_invalid_token(self, mock_verify):
        mock_verify.side_effect = services.FirebaseAuthError("bad token")
        request = self.factory.get(
            "/oauth/v1/me", HTTP_AUTHORIZATION="Bearer bad-token"
        )

        with self.assertRaises(AuthenticationFailed):
            self.authenticator.authenticate(request)

    @patch("apps.auth.services.verify_id_token")
    def test_rejects_token_for_unknown_user(self, mock_verify):
        mock_verify.return_value = {"uid": "uid_unknown", "vm_2fa": True}
        request = self.factory.get(
            "/oauth/v1/me", HTTP_AUTHORIZATION="Bearer good-token"
        )

        with self.assertRaises(AuthenticationFailed):
            self.authenticator.authenticate(request)

    @patch("apps.auth.services.verify_id_token")
    def test_rejects_deactivated_user(self, mock_verify):
        self.user.active = False
        self.user.save(update_fields=["active"])
        mock_verify.return_value = {"uid": "uid_123", "vm_2fa": True}
        request = self.factory.get(
            "/oauth/v1/me", HTTP_AUTHORIZATION="Bearer good-token"
        )

        with self.assertRaises(AuthenticationFailed):
            self.authenticator.authenticate(request)
