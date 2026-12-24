"""Turnstile pedido só em acesso estranho: conta que nunca entrou deste IP ou falhas demais (ADR 0003)."""
import logging
from datetime import timedelta

import requests
from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from apps.audit.models import OauthAuditLog
from apps.audit.services import record
from apps.auth.services import LOGIN_CODE_TTL
from core.exceptions import CaptchaRequired, ExternalServiceError

logger = logging.getLogger(__name__)

TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
TURNSTILE_TIMEOUT_SECONDS = 5
FAILURE_WINDOW = timedelta(minutes=15)
FAILURE_LIMIT = 3
FAILURE_EVENTS = ("login_failed", "login_code_failed")


def ensure_human(email: str, ip_address: str | None, token: str) -> None:
    """Levanta CaptchaRequired quando o acesso é estranho e não veio um token aceito."""
    if not captcha_required(email, ip_address):
        return
    if token:
        if _turnstile_accepts(token, ip_address):
            return
        record("captcha_failed", ip_address=ip_address, email=email)
    raise CaptchaRequired(settings.TURNSTILE_SITE_KEY)


def captcha_required(email: str, ip_address: str | None) -> bool:
    return _recent_failures(email, ip_address) >= FAILURE_LIMIT or not _is_known_ip(email, ip_address)


def _recent_failures(email: str, ip_address: str | None) -> int:
    # Falha de senha não tem conta ligada: o e-mail fica no metadata.
    return OauthAuditLog.objects.filter(
        Q(ip_address=ip_address) | Q(metadata__email__iexact=email) | Q(user__email__iexact=email),
        event__in=FAILURE_EVENTS,
        created_at__gt=timezone.now() - FAILURE_WINDOW,
    ).count()


def _is_known_ip(email: str, ip_address: str | None) -> bool:
    # Um código recém-enviado vale como conhecido: reenviar não pede outro captcha.
    code_still_valid = Q(event="login_code_sent", created_at__gt=timezone.now() - LOGIN_CODE_TTL)
    return OauthAuditLog.objects.filter(
        Q(event="login") | code_still_valid, user__email__iexact=email, ip_address=ip_address
    ).exists()


def _turnstile_accepts(token: str, ip_address: str | None) -> bool:
    try:
        response = requests.post(
            TURNSTILE_VERIFY_URL,
            data={"secret": settings.TURNSTILE_SECRET_KEY, "response": token, "remoteip": ip_address},
            timeout=TURNSTILE_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
    except (requests.RequestException, ValueError) as exc:
        raise ExternalServiceError("Não foi possível verificar o captcha. Tente novamente.") from exc
    if payload.get("success") is True:
        return True
    # Os códigos distinguem token ruim de chave mal configurada; nenhum carrega segredo.
    logger.warning("turnstile recusou o token: %s", payload.get("error-codes"))
    return False
