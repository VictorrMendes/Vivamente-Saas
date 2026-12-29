import datetime
from unittest.mock import patch

import firebase_admin
from firebase_admin import auth
from google.auth.credentials import AnonymousCredentials
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives import serialization
import jwt
from django.test import SimpleTestCase, override_settings
from google.auth.exceptions import TransportError

from rest_framework.exceptions import AuthenticationFailed
from rest_framework.test import APIRequestFactory, APITestCase
from apps.accounts.models import User
from apps.accounts.authentication import FirebaseAuthentication, _get_firebase_app

@override_settings(DEBUG=False)
class FirebaseClockSkewTests(APITestCase):
    """JWTs RS256 reais; apenas certificados e cadastro remoto sao simulados."""
    def setUp(self):
        self.now = datetime.datetime(2026, 9, 23, 14, 0, 0)
        self.timestamp = int(self.now.replace(tzinfo=datetime.timezone.utc).timestamp())
        self.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        public_key = self.key.public_key().public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo,
        ).decode()
        self.app = firebase_admin.initialize_app(
            AnonymousCredentials(), {'projectId':'clock-test'}, name='clock-skew-test',
        )
        self.addCleanup(firebase_admin.delete_app, self.app)
        client = auth._get_client(self.app)
        self.remote_user = auth.UserRecord({'localId':'test-uid','validSince':'0','disabled':False})
        self.remote_lookup = patch.object(client, 'get_user', return_value=self.remote_user).start()
        self.addCleanup(patch.stopall)
        patch('firebase_admin.auth._get_client', return_value=client).start()
        patch('google.oauth2.id_token._fetch_certs', return_value={'test-key':public_key}).start()
        patch('google.auth._helpers.utcnow', return_value=self.now).start()
        patch('apps.accounts.authentication._get_firebase_app', return_value=self.app).start()
        self.local_patch = patch('apps.accounts.authentication.User.objects.filter')
        self.local_users = self.local_patch.start()

    def token(self, iat_offset=2, exp_offset=3600, audience='clock-test', key=None, second_factor=True):
        return jwt.encode({
            'iss':'https://securetoken.google.com/clock-test',
            'aud':audience, 'sub':'test-uid',
            'iat':self.timestamp + iat_offset, 'exp':self.timestamp + exp_offset,
            'auth_time':self.timestamp - 60,
            **({'vm_2fa': True} if second_factor else {}),
        }, key or self.key, algorithm='RS256', headers={'kid':'test-key'})

    def verify(self, token):
        request = APIRequestFactory().get('/api/v1/me', HTTP_AUTHORIZATION='Bearer ' + token)
        return FirebaseAuthentication().authenticate(request)

    def test_accepts_token_issued_two_seconds_ahead(self):
        self.verify(self.token())
        self.remote_lookup.assert_not_called()

    def test_me_answers_without_asking_firebase_about_the_account(self):
        self.local_patch.stop()
        User.objects.create(firebase_uid='test-uid', email='t@teste.com', role='THERAPIST', active=True)
        response = self.client.get('/api/v1/me', HTTP_AUTHORIZATION='Bearer ' + self.token())
        self.assertEqual(response.status_code, 200)
        self.remote_lookup.assert_not_called()

    def test_certificate_outage_is_unavailable_not_logged_out(self):
        patch('google.oauth2.id_token._fetch_certs', side_effect=TransportError('fora do ar')).start()
        with self.assertLogs('api.errors', 'ERROR'):
            response = self.client.get('/api/v1/me', HTTP_AUTHORIZATION='Bearer ' + self.token())
        self.assertEqual(response.status_code, 503)

    def test_rejects_token_issued_beyond_tolerance(self):
        with self.assertRaises(AuthenticationFailed):
            self.verify(self.token(iat_offset=6))

    def test_accepts_token_at_five_second_boundary(self):
        self.verify(self.token(iat_offset=5))

    def test_rejects_expired_token_beyond_tolerance(self):
        with self.assertRaises(AuthenticationFailed):
            self.verify(self.token(iat_offset=-100, exp_offset=-6))

    def test_rejects_wrong_signature(self):
        other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        with self.assertRaises(AuthenticationFailed):
            self.verify(self.token(key=other_key))

    def test_rejects_other_project(self):
        with self.assertRaises(AuthenticationFailed):
            self.verify(self.token(audience='other-project'))

    def test_does_not_ask_firebase_about_revocation_on_each_request(self):
        # ADR 0006: a revogação vale na renovação da sessão, não em cada requisição.
        self.remote_lookup.side_effect = AssertionError('consultou o Firebase')
        self.verify(self.token(iat_offset=-1))
        self.remote_lookup.assert_not_called()

    @override_settings(LOGIN_SECOND_FACTOR=True)
    def test_rejects_signed_token_without_second_factor(self):
        with self.assertRaisesMessage(AuthenticationFailed, 'segunda etapa'):
            self.verify(self.token(second_factor=False))

    def test_rejects_inactive_local_user(self):
        self.local_users.return_value.first.return_value.active = False
        with self.assertRaisesMessage(AuthenticationFailed, 'não autorizado'):
            self.verify(self.token())


class FirebaseAppTimeoutTests(SimpleTestCase):
    @patch('apps.accounts.authentication.credentials')
    @patch('apps.accounts.authentication.firebase_admin')
    def test_firebase_calls_give_up_before_the_worker_is_killed(self, admin, credentials):
        admin.get_app.side_effect = ValueError
        # Com o arquivo de credencial e com a credencial padrão do ambiente.
        for path in (__file__, ''):
            with self.subTest(path=path), override_settings(FIREBASE_CREDENTIALS_PATH=path):
                _get_firebase_app()
                self.assertEqual(admin.initialize_app.call_args.kwargs['options'], {'httpTimeout': 10})
