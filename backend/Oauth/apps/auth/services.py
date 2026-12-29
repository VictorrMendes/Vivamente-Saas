import functools
import secrets
import uuid
from datetime import timedelta

import requests
from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from firebase_admin import auth as firebase_auth
from firebase_admin.auth import CertificateFetchError, EmailAlreadyExistsError
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, Throttled

from apps.audit.models import OauthAuditLog
from apps.audit.services import record, record_if_external_service_fails
from apps.auth import back_sync, emails
from apps.auth.models import IdentitySyncOutbox, LoginChallenge, OauthUser
from core.exceptions import ExternalServiceError
from core.firebase import get_firebase_app

IDENTITY_TOOLKIT_SIGN_IN_URL = (
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword"
)
SIGN_IN_WITH_CUSTOM_TOKEN_URL = "https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken"
SECURE_TOKEN_URL = "https://securetoken.googleapis.com/v1/token"
ACCOUNTS_UPDATE_URL = "https://identitytoolkit.googleapis.com/v1/accounts:update"
ACCOUNTS_RESET_PASSWORD_URL = (
    "https://identitytoolkit.googleapis.com/v1/accounts:resetPassword"
)
FIREBASE_CLOCK_SKEW_SECONDS = 5
FIREBASE_UNAVAILABLE = "Falha de comunicacao com o Firebase."
LOGIN_CODE_TTL = timedelta(minutes=10)
LOGIN_CODE_MAX_ATTEMPTS = 5
LOGIN_CODE_MAX_SENT = 5  # por conta, dentro de LOGIN_CODE_TTL
INVALID_LOGIN_CODE = "Código inválido ou expirado."
# Marca no ID token de quem passou pela segunda etapa; sobrevive à renovação da sessão (ADR 0003).
SECOND_FACTOR_CLAIM = "vm_2fa"


class FirebaseAuthError(ExternalServiceError):
    pass


def _identity_toolkit(url, error_msg, **body):
    """POST na API REST do Firebase; resposta != 200 vira FirebaseAuthError(error_msg)."""
    try:
        response = requests.post(url, timeout=10, params={"key": settings.FIREBASE_WEB_API_KEY}, **body)
    except requests.exceptions.RequestException as exc:
        raise ExternalServiceError(FIREBASE_UNAVAILABLE) from exc
    if response.status_code != 200:
        raise FirebaseAuthError(error_msg)
    return response.json()


def _firebase_admin_call(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        get_firebase_app()
        try:
            return func(*args, **kwargs)
        except Exception as exc:
            raise ExternalServiceError(FIREBASE_UNAVAILABLE) from exc

    return wrapper


def create_user(email, password, role):
    get_firebase_app()

    try:
        firebase_user = firebase_auth.create_user(email=email, password=password)
        firebase_auth.set_custom_user_claims(firebase_user.uid, {"role": role})
    except EmailAlreadyExistsError as exc:
        # Sinal especifico (nao a mensagem generica abaixo) - quem chama
        # (ex.: criar acesso a partir da fila institucional) precisa
        # distinguir "ja existe conta" de uma falha real do Firebase.
        raise ExternalServiceError("Ja existe uma conta com esse e-mail.") from exc
    except Exception as exc:
        raise ExternalServiceError(FIREBASE_UNAVAILABLE) from exc

    try:
        with transaction.atomic():
            user = OauthUser.objects.create(
                firebase_uid=firebase_user.uid, email=email, role=role
            )
            back_sync.enqueue_identity_event(user, IdentitySyncOutbox.PUT)
        return user
    except Exception:
        firebase_auth.delete_user(firebase_user.uid)
        raise


def login_with_password(email, password):
    payload = _identity_toolkit(
        IDENTITY_TOOLKIT_SIGN_IN_URL, "E-mail ou senha incorretos.",
        json={"email": email, "password": password, "returnSecureToken": True},
    )
    return {
        "idToken": payload["idToken"],
        "refreshToken": payload["refreshToken"],
        "expiresIn": int(payload["expiresIn"]),
        "firebase_uid": payload["localId"],
    }


@_firebase_admin_call
def _create_second_factor_token(firebase_uid: str) -> str:
    return firebase_auth.create_custom_token(firebase_uid, {SECOND_FACTOR_CLAIM: True}).decode()


def sign_in_after_second_factor(firebase_uid: str) -> dict[str, str | int]:
    """Abre a sessão no Firebase por custom token: os tokens da conferência da senha não têm a marca."""
    payload = _identity_toolkit(
        SIGN_IN_WITH_CUSTOM_TOKEN_URL, "Não foi possível abrir a sessão.",
        json={"token": _create_second_factor_token(firebase_uid), "returnSecureToken": True},
    )
    return {
        "idToken": payload["idToken"],
        "refreshToken": payload["refreshToken"],
        "expiresIn": int(payload["expiresIn"]),
    }


def refresh_id_token(refresh_token):
    payload = _identity_toolkit(
        SECURE_TOKEN_URL, "Refresh token invalido.",
        data={"grant_type": "refresh_token", "refresh_token": refresh_token},
    )
    return {
        "idToken": payload["id_token"],
        # A Firebase rotaciona o refresh token a cada uso - o antigo enviado
        # acima ja fica invalido depois desta chamada. Sem devolver o novo
        # aqui, a view nao teria como reemitir o cookie e a proxima renovacao
        # falharia.
        "refreshToken": payload["refresh_token"],
        "expiresIn": int(payload["expires_in"]),
        "firebase_uid": payload["user_id"],
    }


def verify_id_token(id_token):
    get_firebase_app()

    try:
        # Conferencia local (assinatura e validade), sem ida ao Firebase a cada
        # requisicao. A revogacao vale na renovacao da sessao (ADR 0006).
        return firebase_auth.verify_id_token(
            id_token,
            # Mesma tolerancia curta do Back.
            clock_skew_seconds=FIREBASE_CLOCK_SKEW_SECONDS,
        )
    except CertificateFetchError as exc:
        raise ExternalServiceError(FIREBASE_UNAVAILABLE) from exc
    except Exception as exc:
        raise FirebaseAuthError("Token invalido ou expirado.") from exc


@_firebase_admin_call
def revoke_refresh_tokens(firebase_uid):
    firebase_auth.revoke_refresh_tokens(firebase_uid)


@_firebase_admin_call
def generate_email_verification_link(email):
    return firebase_auth.generate_email_verification_link(email)


@_firebase_admin_call
def generate_password_reset_link(email):
    return firebase_auth.generate_password_reset_link(email)


def confirm_email_verification(oob_code):
    return _identity_toolkit(
        ACCOUNTS_UPDATE_URL, "Codigo de verificacao invalido ou expirado.", json={"oobCode": oob_code},
    )["email"]


def confirm_password_reset(oob_code, new_password):
    return _identity_toolkit(
        ACCOUNTS_RESET_PASSWORD_URL, "Codigo de redefinicao invalido ou expirado.",
        json={"oobCode": oob_code, "newPassword": new_password},
    )["email"]


@_firebase_admin_call
def delete_user(firebase_uid):
    firebase_auth.delete_user(firebase_uid)


@_firebase_admin_call
def set_user_disabled(firebase_uid, disabled):
    firebase_auth.update_user(firebase_uid, disabled=disabled)


@_firebase_admin_call
def set_user_role(firebase_uid, role):
    firebase_auth.set_custom_user_claims(firebase_uid, {"role": role})


def ensure_admin_remains(actor: OauthUser, target: OauthUser) -> None:
    """Recusa desativar, rebaixar ou excluir o que deixaria o sistema sem administrador.

    Chamar dentro de transaction.atomic(), antes de mexer no Firebase. Ninguém altera a própria
    conta, e quem altera a de outro precisa continuar administrador ativo depois da trava: logo,
    sempre sobra pelo menos um."""
    if actor.pk == target.pk:
        raise PermissionDenied("Você não pode desativar, rebaixar ou excluir a própria conta.")
    # ponytail: a trava dura as chamadas ao Firebase; ação rara, só de administrador.
    admins = OauthUser.objects.select_for_update().filter(role="ADMIN", active=True).order_by("pk")
    if actor.pk not in [admin.pk for admin in admins]:
        raise PermissionDenied("Sua conta não é mais a de um administrador ativo.")


def _hash_login_code(token: uuid.UUID, code: str) -> str:
    return salted_hmac("login-code", f"{token}:{code}", algorithm="sha256").hexdigest()


def start_login_challenge(user: OauthUser, ip_address: str | None = None) -> LoginChallenge:
    """Gera um código novo, invalida o anterior e o envia ao e-mail da conta."""
    sent = OauthAuditLog.objects.filter(
        user=user, event="login_code_sent", created_at__gt=timezone.now() - LOGIN_CODE_TTL
    )
    if sent.count() >= LOGIN_CODE_MAX_SENT:
        raise Throttled(detail="Muitos códigos pedidos. Aguarde alguns minutos.")

    code = f"{secrets.randbelow(1_000_000):06d}"
    token = uuid.uuid4()
    challenge, _ = LoginChallenge.objects.update_or_create(
        user=user,
        defaults={
            "token": token,
            "code_hash": _hash_login_code(token, code),
            "attempts": 0,
            "expires_at": timezone.now() + LOGIN_CODE_TTL,
        },
    )
    with record_if_external_service_fails(user, "login_code_send_failed"):
        emails.send_login_code(user.email, code)
    record("login_code_sent", user=user, ip_address=ip_address)
    return challenge


def verify_login_challenge(token: uuid.UUID, code: str, ip_address: str | None = None) -> OauthUser:
    """Consome o desafio e devolve a conta. A tentativa é contada antes de comparar, no próprio
    UPDATE, para pedidos simultâneos não passarem do limite."""
    counted = LoginChallenge.objects.filter(
        token=token, expires_at__gt=timezone.now(), attempts__lt=LOGIN_CODE_MAX_ATTEMPTS
    ).update(attempts=F("attempts") + 1)
    challenge = LoginChallenge.objects.select_related("user").filter(token=token).first() if counted else None
    if challenge is None:
        raise AuthenticationFailed(INVALID_LOGIN_CODE)
    if not constant_time_compare(challenge.code_hash, _hash_login_code(token, code)):
        record("login_code_failed", user=challenge.user, ip_address=ip_address)
        raise AuthenticationFailed(INVALID_LOGIN_CODE)
    # Apagar é o consumo: de dois pedidos iguais ao mesmo tempo, só um apaga.
    if not LoginChallenge.objects.filter(pk=challenge.pk, token=token).delete()[0]:
        raise AuthenticationFailed(INVALID_LOGIN_CODE)
    if not challenge.user.active:
        raise AuthenticationFailed("Conta desativada.")
    return challenge.user
