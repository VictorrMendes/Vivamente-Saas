from contextlib import contextmanager

from core.exceptions import ExternalServiceError

from .models import OauthAuditLog


def record(event, user=None, ip_address=None, **metadata):
    OauthAuditLog.objects.create(user=user, event=event, ip_address=ip_address, metadata=metadata)


@contextmanager
def record_if_external_service_fails(user, event, **metadata):
    """Grava o evento de falha quando o serviço externo (Firebase, Resend) falha; o erro segue adiante."""
    try:
        yield
    except ExternalServiceError:
        record(event, user=user, **metadata)
        raise
