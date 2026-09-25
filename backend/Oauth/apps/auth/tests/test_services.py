from unittest.mock import MagicMock, patch

import requests
from django.db import IntegrityError
from django.test import TestCase
from firebase_admin.auth import CertificateFetchError, EmailAlreadyExistsError

from apps.auth import services
from apps.auth.models import OauthUser
from core.exceptions import ExternalServiceError


class CreateUserTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_creates_firebase_user_and_local_mirror(
        self, mock_firebase_auth, mock_get_app
    ):
        mock_firebase_user = MagicMock(uid="uid_123")
        mock_firebase_auth.create_user.return_value = mock_firebase_user

        user = services.create_user("ana@x.com", "senha123", "THERAPIST")

        mock_firebase_auth.set_custom_user_claims.assert_called_once_with(
            "uid_123", {"role": "THERAPIST"}
        )
        self.assertEqual(user.firebase_uid, "uid_123")
        self.assertEqual(OauthUser.objects.count(), 1)

    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_duplicate_email_raises_specific_message(
        self, mock_firebase_auth, mock_get_app
    ):
        mock_firebase_auth.create_user.side_effect = EmailAlreadyExistsError(
            "email ja existe", None, None
        )

        with self.assertRaises(ExternalServiceError) as ctx:
            services.create_user("ana@x.com", "senha123", "THERAPIST")

        self.assertIn("Ja existe uma conta", str(ctx.exception))
        self.assertEqual(OauthUser.objects.count(), 0)


class CreateUserCompensationTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_deletes_firebase_user_when_local_mirror_fails(
        self, mock_firebase_auth, mock_get_app
    ):
        OauthUser.objects.create(
            firebase_uid="uid_dup", email="existing@x.com", role="THERAPIST"
        )
        mock_firebase_auth.create_user.return_value = MagicMock(uid="uid_dup")

        with self.assertRaises(IntegrityError):
            services.create_user("nova@x.com", "senha123", "ADMIN")

        mock_firebase_auth.delete_user.assert_called_once_with("uid_dup")


class LoginWithPasswordTests(TestCase):
    @patch("apps.auth.services.requests.post")
    def test_returns_tokens_on_success(self, mock_post):
        mock_post.return_value = MagicMock(
            status_code=200,
            json=lambda: {
                "idToken": "id-token",
                "refreshToken": "refresh-token",
                "expiresIn": "3600",
                "localId": "uid_123",
            },
        )

        result = services.login_with_password("ana@x.com", "senha123")

        self.assertEqual(result["idToken"], "id-token")
        self.assertEqual(result["expiresIn"], 3600)
        self.assertEqual(result["firebase_uid"], "uid_123")

    @patch("apps.auth.services.requests.post")
    def test_raises_on_invalid_credentials(self, mock_post):
        mock_post.return_value = MagicMock(status_code=400, json=lambda: {})

        with self.assertRaises(services.FirebaseAuthError):
            services.login_with_password("ana@x.com", "wrong")


class RefreshIdTokenTests(TestCase):
    @patch("apps.auth.services.requests.post")
    def test_returns_new_id_token(self, mock_post):
        mock_post.return_value = MagicMock(
            status_code=200,
            json=lambda: {
                "id_token": "new-id-token",
                "refresh_token": "rotated-refresh-token",
                "expires_in": "3600",
                "user_id": "uid_123",
            },
        )

        result = services.refresh_id_token("refresh-token")

        self.assertEqual(result["idToken"], "new-id-token")
        self.assertEqual(result["expiresIn"], 3600)
        self.assertEqual(result["firebase_uid"], "uid_123")

    @patch("apps.auth.services.requests.post")
    def test_returns_rotated_refresh_token(self, mock_post):
        # A Firebase sempre rotaciona o refresh token a cada uso - sem
        # devolver o novo valor aqui, a RefreshView não teria como reemitir
        # o cookie e a próxima renovação falharia (o antigo já foi invalidado).
        mock_post.return_value = MagicMock(
            status_code=200,
            json=lambda: {
                "id_token": "new-id-token",
                "refresh_token": "rotated-refresh-token",
                "expires_in": "3600",
                "user_id": "uid_123",
            },
        )

        result = services.refresh_id_token("refresh-token")

        self.assertEqual(result["refreshToken"], "rotated-refresh-token")

    @patch("apps.auth.services.requests.post")
    def test_raises_on_invalid_refresh_token(self, mock_post):
        mock_post.return_value = MagicMock(status_code=400, json=lambda: {})

        with self.assertRaises(services.FirebaseAuthError):
            services.refresh_id_token("bad-refresh-token")


class VerifyIdTokenTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_returns_decoded_claims(self, mock_firebase_auth, mock_get_app):
        mock_firebase_auth.verify_id_token.return_value = {"uid": "uid_123"}

        claims = services.verify_id_token("id-token")

        self.assertEqual(claims["uid"], "uid_123")
        mock_firebase_auth.verify_id_token.assert_called_once_with(
            "id-token", check_revoked=True, clock_skew_seconds=5
        )

    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_raises_on_invalid_token(self, mock_firebase_auth, mock_get_app):
        mock_firebase_auth.verify_id_token.side_effect = ValueError("bad token")

        with self.assertRaises(services.FirebaseAuthError):
            services.verify_id_token("bad-token")

    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_certificate_fetch_failure_is_external_service_error_not_auth_error(
        self, mock_firebase_auth, mock_get_app
    ):
        mock_firebase_auth.verify_id_token.side_effect = CertificateFetchError(
            "network down", cause=Exception("network down")
        )

        with self.assertRaises(ExternalServiceError) as ctx:
            services.verify_id_token("id-token")

        self.assertNotIsInstance(ctx.exception, services.FirebaseAuthError)


class RevokeRefreshTokensTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_calls_admin_sdk_revoke(self, mock_firebase_auth, mock_get_app):
        services.revoke_refresh_tokens("uid_123")

        mock_firebase_auth.revoke_refresh_tokens.assert_called_once_with("uid_123")


class GenerateEmailVerificationLinkTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_returns_link_from_admin_sdk(self, mock_firebase_auth, mock_get_app):
        mock_firebase_auth.generate_email_verification_link.return_value = (
            "https://link/verify"
        )

        link = services.generate_email_verification_link("ana@x.com")

        self.assertEqual(link, "https://link/verify")
        mock_firebase_auth.generate_email_verification_link.assert_called_once_with(
            "ana@x.com"
        )


class GeneratePasswordResetLinkTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_returns_link_from_admin_sdk(self, mock_firebase_auth, mock_get_app):
        mock_firebase_auth.generate_password_reset_link.return_value = (
            "https://link/reset"
        )

        link = services.generate_password_reset_link("ana@x.com")

        self.assertEqual(link, "https://link/reset")
        mock_firebase_auth.generate_password_reset_link.assert_called_once_with(
            "ana@x.com"
        )


class ConfirmEmailVerificationTests(TestCase):
    @patch("apps.auth.services.requests.post")
    def test_returns_confirmed_email(self, mock_post):
        mock_post.return_value = MagicMock(
            status_code=200, json=lambda: {"email": "ana@x.com"}
        )

        email = services.confirm_email_verification("oob-code")

        self.assertEqual(email, "ana@x.com")

    @patch("apps.auth.services.requests.post")
    def test_raises_on_invalid_code(self, mock_post):
        mock_post.return_value = MagicMock(status_code=400, json=lambda: {})

        with self.assertRaises(services.FirebaseAuthError):
            services.confirm_email_verification("bad-code")


class ConfirmPasswordResetTests(TestCase):
    @patch("apps.auth.services.requests.post")
    def test_returns_email_of_reset_account(self, mock_post):
        mock_post.return_value = MagicMock(
            status_code=200, json=lambda: {"email": "ana@x.com"}
        )

        email = services.confirm_password_reset("oob-code", "novaSenha123")

        self.assertEqual(email, "ana@x.com")

    @patch("apps.auth.services.requests.post")
    def test_raises_on_invalid_code(self, mock_post):
        mock_post.return_value = MagicMock(status_code=400, json=lambda: {})

        with self.assertRaises(services.FirebaseAuthError):
            services.confirm_password_reset("bad-code", "novaSenha123")


class DeleteUserTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_calls_admin_sdk_delete(self, mock_firebase_auth, mock_get_app):
        services.delete_user("uid_123")

        mock_firebase_auth.delete_user.assert_called_once_with("uid_123")


class SetUserDisabledTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_disables_user(self, mock_firebase_auth, mock_get_app):
        services.set_user_disabled("uid_123", disabled=True)

        mock_firebase_auth.update_user.assert_called_once_with(
            "uid_123", disabled=True
        )

    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_reenables_user(self, mock_firebase_auth, mock_get_app):
        services.set_user_disabled("uid_123", disabled=False)

        mock_firebase_auth.update_user.assert_called_once_with(
            "uid_123", disabled=False
        )


class SetUserRoleTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_sets_custom_claim(self, mock_firebase_auth, mock_get_app):
        services.set_user_role("uid_123", "ADMIN")

        mock_firebase_auth.set_custom_user_claims.assert_called_once_with(
            "uid_123", {"role": "ADMIN"}
        )


class RevokeRefreshTokensFailureTests(TestCase):
    @patch("apps.auth.services.get_firebase_app")
    @patch("apps.auth.services.firebase_auth")
    def test_wraps_admin_sdk_error_as_external_service_error(
        self, mock_firebase_auth, mock_get_app
    ):
        mock_firebase_auth.revoke_refresh_tokens.side_effect = ValueError("boom")

        with self.assertRaises(ExternalServiceError) as ctx:
            services.revoke_refresh_tokens("uid_123")

        self.assertNotIsInstance(ctx.exception, services.FirebaseAuthError)


class LoginWithPasswordNetworkFailureTests(TestCase):
    @patch("apps.auth.services.requests.post")
    def test_wraps_connection_error_as_external_service_error(self, mock_post):
        mock_post.side_effect = requests.exceptions.ConnectionError("no route")

        with self.assertRaises(ExternalServiceError) as ctx:
            services.login_with_password("ana@x.com", "senha123")

        self.assertNotIsInstance(ctx.exception, services.FirebaseAuthError)


class IdentityToolkitRequestTests(TestCase):
    """Formato da chamada HTTP de cada operação (URL, chave, corpo, timeout)."""

    @patch("apps.auth.services.requests.post")
    def test_each_call_sends_key_body_and_timeout(self, mock_post):
        mock_post.return_value = MagicMock(status_code=200, json=lambda: {
            "idToken": "t", "refreshToken": "r", "expiresIn": "1", "localId": "u", "id_token": "t",
            "refresh_token": "r", "expires_in": "1", "user_id": "u", "email": "ana@x.com",
        })
        cases = [
            (lambda: services.login_with_password("ana@x.com", "s"), services.IDENTITY_TOOLKIT_SIGN_IN_URL,
             {"json": {"email": "ana@x.com", "password": "s", "returnSecureToken": True}}),
            (lambda: services.refresh_id_token("rt"), services.SECURE_TOKEN_URL,
             {"data": {"grant_type": "refresh_token", "refresh_token": "rt"}}),
            (lambda: services.confirm_email_verification("oob"), services.ACCOUNTS_UPDATE_URL,
             {"json": {"oobCode": "oob"}}),
            (lambda: services.confirm_password_reset("oob", "nova"), services.ACCOUNTS_RESET_PASSWORD_URL,
             {"json": {"oobCode": "oob", "newPassword": "nova"}}),
        ]
        with self.settings(FIREBASE_WEB_API_KEY="web-key"):
            for call, url, body in cases:
                with self.subTest(url=url):
                    mock_post.reset_mock()
                    call()
                    mock_post.assert_called_once_with(url, timeout=10, params={"key": "web-key"}, **body)
