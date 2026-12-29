import logging
import os

import firebase_admin
from django.conf import settings
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials
from rest_framework import exceptions
from rest_framework.authentication import BaseAuthentication
from rest_framework.request import Request

from .dev_tokens import decode_dev_token
from .models import User

logger = logging.getLogger("api.errors")

FIREBASE_CLOCK_SKEW_SECONDS = 5
# Menor que o limite do Gunicorn: Firebase lento vira erro, não worker morto.
FIREBASE_HTTP_TIMEOUT_SECONDS = 10
# Marca que o Oauth grava na sessão aberta com o código por e-mail (ADR 0003).
SECOND_FACTOR_CLAIM = "vm_2fa"


class IdentityUnavailable(exceptions.APIException):
    """Sem os certificados do Google não dá para julgar o token: não é sessão inválida (401)."""

    status_code = 503
    default_detail = "Não foi possível conferir a sessão agora. Tente novamente."


def _get_firebase_app():
    try:
        return firebase_admin.get_app()
    except ValueError:
        pass
    options = {"httpTimeout": FIREBASE_HTTP_TIMEOUT_SECONDS}
    cred_path = settings.FIREBASE_CREDENTIALS_PATH
    if cred_path and os.path.exists(cred_path):
        return firebase_admin.initialize_app(credentials.Certificate(cred_path), options=options)
    return firebase_admin.initialize_app(options=options)


class FirebaseAuthentication(BaseAuthentication):
    def authenticate(self, request: Request) -> tuple[User, None] | None:
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return None
        token = header.removeprefix("Bearer ")

        claims = decode_dev_token(token) if settings.DEBUG else None
        if claims is None:
            try:
                # Conferência local (assinatura e validade), sem ida ao Firebase a cada
                # requisição. Conta desativada é barrada abaixo, no User local (ADR 0006).
                claims = firebase_auth.verify_id_token(
                    token, app=_get_firebase_app(),
                    # Pequenas diferencas de relogio nao invalidam tokens recem-emitidos.
                    clock_skew_seconds=FIREBASE_CLOCK_SKEW_SECONDS,
                )
            except firebase_auth.CertificateFetchError as exc:
                logger.error("Certificados do Firebase indisponíveis (%s)", type(exc).__name__)
                raise IdentityUnavailable() from exc
            except Exception as exc:
                raise exceptions.AuthenticationFailed("Token inválido ou expirado") from exc
            # Com a segunda etapa ligada: sem a marca, o token veio só da senha (ex.: direto do Firebase).
            if settings.LOGIN_SECOND_FACTOR and claims.get(SECOND_FACTOR_CLAIM) is not True:
                raise exceptions.AuthenticationFailed("Sessão sem a segunda etapa. Entre novamente.")

        # A role de negocio vem sempre do User local, nunca da claim do
        # Firebase - o Oauth e quem decide/propaga role via API interna
        # (apps.accounts.internal_views), o token do usuario final so prova
        # identidade.
        user = User.objects.filter(firebase_uid=claims["uid"]).first()
        if user is None or not user.active:
            raise exceptions.AuthenticationFailed("Usuário não autorizado.")
        return (user, None)

    def authenticate_header(self, request):
        return "Bearer"
