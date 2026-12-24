import time
from unittest.mock import patch

import jwt
from django.conf import settings
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APITestCase

from apps.accounts.dev_tokens import DEV_TOKEN_ISSUER, create_dev_token, decode_dev_token
from apps.accounts.models import User


class DevTokenClaimsTests(SimpleTestCase):
    def test_token_carries_iat_and_24h_exp(self):
        before = int(time.time())
        claims = decode_dev_token(create_dev_token("u1", "u1@teste.com", "THERAPIST"))
        self.assertEqual((claims["uid"], claims["iss"]), ("u1", DEV_TOKEN_ISSUER))
        self.assertGreaterEqual(claims["iat"], before)
        self.assertEqual(claims["exp"] - claims["iat"], 24 * 60 * 60)

    def test_rejects_expired_or_without_exp(self):
        now = int(time.time())
        base = {"uid": "u1", "email": "u1@teste.com", "role": "THERAPIST", "iss": DEV_TOKEN_ISSUER}
        expired = jwt.encode({**base, "iat": now - 7200, "exp": now - 3600}, settings.SECRET_KEY, algorithm="HS256")
        without_exp = jwt.encode(base, settings.SECRET_KEY, algorithm="HS256")
        self.assertIsNone(decode_dev_token(expired))
        self.assertIsNone(decode_dev_token(without_exp))


class DevTokenOnlyInDebugTests(APITestCase):
    def setUp(self):
        User.objects.create(firebase_uid="u1", email="u1@teste.com", role=User.THERAPIST)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {create_dev_token('u1', 'u1@teste.com', 'THERAPIST')}")

    @override_settings(DEBUG=True)
    def test_accepted_with_debug(self):
        self.assertEqual(self.client.get("/api/v1/me").status_code, 200)

    @override_settings(DEBUG=False)
    def test_refused_without_debug(self):
        # Fora de DEBUG o token cai na verificação do Firebase, que o recusa.
        with patch("apps.accounts.authentication.firebase_auth.verify_id_token", side_effect=ValueError("not firebase")):
            self.assertEqual(self.client.get("/api/v1/me").status_code, 401)
