from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.request import Request

from apps.auth import services
from apps.auth.models import OauthUser


class FirebaseTokenAuthentication(BaseAuthentication):
    def authenticate(self, request: Request) -> tuple[OauthUser, dict] | None:
        auth_header = request.headers.get("Authorization", "")

        if not auth_header.startswith("Bearer "):
            return None

        id_token = auth_header.removeprefix("Bearer ").strip()

        try:
            claims = services.verify_id_token(id_token)
        except services.FirebaseAuthError as exc:
            raise AuthenticationFailed(str(exc)) from exc

        # Com a segunda etapa ligada: sem a marca, o token veio só da senha (ex.: direto do Firebase).
        if settings.LOGIN_SECOND_FACTOR and claims.get(services.SECOND_FACTOR_CLAIM) is not True:
            raise AuthenticationFailed("Sessao sem a segunda etapa. Entre novamente.")

        try:
            user = OauthUser.objects.get(firebase_uid=claims["uid"])
        except OauthUser.DoesNotExist as exc:
            raise AuthenticationFailed("Usuario nao encontrado.") from exc

        if not user.active:
            raise AuthenticationFailed("Conta desativada.")

        return (user, claims)

    def authenticate_header(self, request):
        return "Bearer"


class LogoutTokenAuthentication(FirebaseTokenAuthentication):
    """Invalid credentials must not prevent clearing this browser's cookie.

    Only used by logout. Revocation of other devices still requires a verified user.
    """

    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except AuthenticationFailed:
            return None


class RefreshCookieAuthentication(BaseAuthentication):
    """Não autentica ninguém: a credencial do refresh é o próprio cookie, validado na view.

    Existe só para o DRF responder 401 (e não 403) quando a view recusa e para nunca
    validar um Bearer enviado junto (isso custaria uma ida ao Firebase antes do limite de taxa)."""

    def authenticate(self, request):
        return None

    def authenticate_header(self, request):
        return "Cookie"
