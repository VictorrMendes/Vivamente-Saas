from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.serializers import BaseSerializer

from apps.accounts.models import User
from apps.notifications.models import Notification
from config.mixins import ensure_owned, resolve_own_professional_or_403

from .models import Payment

ALLOWED_TRANSITIONS = {
    Payment.PENDING: {Payment.PAID, Payment.CANCELLED},
    Payment.PAID: set(),
    Payment.CANCELLED: set(),
}


def _generate_receipt_number(instance):
    instance.receipt_number = f"REC-{instance.id:06d}"
    instance.save(update_fields=["receipt_number"])


def create_payment(user, serializer):
    client = serializer.validated_data["client"]
    appointment = serializer.validated_data.get("appointment")
    if user.role == User.ADMIN:
        professional = serializer.validated_data["professional"]
    else:
        professional = resolve_own_professional_or_403(user)
    ensure_owned(professional, client=client, appointment=appointment)

    extra = {"professional": professional}
    if serializer.validated_data.get("status") == Payment.PAID and "paid_at" not in serializer.validated_data:
        extra["paid_at"] = timezone.now()

    with transaction.atomic():
        serializer.save(**extra)
        _generate_receipt_number(serializer.instance)

    if serializer.instance.status == Payment.PENDING:
        Notification.objects.create(
            user=professional.user,
            title="Novo pagamento pendente",
            body=f'Pagamento de R$ {serializer.instance.amount} pendente para {client.name}.',
        )


@transaction.atomic
def update_payment(serializer: BaseSerializer) -> None:
    # Relê travando a linha: o save grava todos os campos, e uma leitura velha devolveria PAID para PENDING.
    instance = Payment.objects.select_for_update().get(pk=serializer.instance.pk)
    serializer.instance = instance
    client = serializer.validated_data.get("client", instance.client)
    appointment = serializer.validated_data.get("appointment", instance.appointment)
    professional = serializer.validated_data.get("professional", instance.professional)
    ensure_owned(professional, client=client, appointment=appointment)

    new_status = serializer.validated_data.get("status")
    extra = {}
    if new_status and new_status != instance.status:
        if new_status not in ALLOWED_TRANSITIONS.get(instance.status, set()):
            raise ValidationError({"status": f"Não é possível ir de {instance.status} para {new_status}."})
        if new_status == Payment.PAID and "paid_at" not in serializer.validated_data:
            extra["paid_at"] = timezone.now()

    serializer.save(**extra)
