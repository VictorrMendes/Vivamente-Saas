"""Marcar e editar consultas (inclusive séries recorrentes)."""
from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError
from rest_framework.serializers import BaseSerializer

from apps.accounts.models import User
from config.mixins import resolve_own_professional_or_403

from ..models import Appointment
from .recurrence import series_periods
from .rules import (
    OVERLAP_ERROR,
    lock_package,
    notify_if_package_low,
    validate_client_change,
    validate_no_overlap,
    validate_ownership,
    validate_package,
    validate_package_ownership,
)

# Depois que o atendimento começa, o horário, o cliente e o pacote são fatos (o cronômetro, o prontuário
# e a contagem de sessões dependem deles); observações e valor continuam corrigíveis.
_EDITABLE_AFTER_START = {"notes", "price"}
_STARTED_STATUSES = (Appointment.IN_PROGRESS, Appointment.COMPLETED, Appointment.NO_SHOW)
# Alterar qualquer um destes invalida a confirmação já dada: a consulta volta a pendente.
_SCHEDULE_FIELDS = ("starts_at", "ends_at", "client", "professional", "service", "modality", "call_link")


@transaction.atomic
def create_appointment(user, serializer):
    """Cria a consulta; com recurrence/occurrences cria a série toda ou nada.

    serializer.instance fica sendo a 1ª consulta; serializer.series lista todas.
    """
    data = serializer.validated_data
    recurrence = data.pop("recurrence", None)
    occurrences = data.pop("occurrences", 1)
    client = data.get("client")
    package = lock_package(data["package"].pk) if data.get("package") else None
    if package is not None:
        data["package"] = package

    if user.role == User.ADMIN:
        professional = data["professional"]
    else:
        professional = resolve_own_professional_or_403(user)

    validate_ownership(professional, client, data.get("service"))
    validate_package(professional, client, package)
    if package is not None and occurrences > package.remaining_sessions:
        raise ValidationError({"package": f"Pacote com apenas {package.remaining_sessions} sessão(ões) restante(s)."})

    periods = series_periods(data["starts_at"], data["ends_at"], recurrence, occurrences)
    for start, end in periods:
        validate_no_overlap(professional, start, end)

    try:
        # Savepoint próprio: se a constraint do banco rejeitar (corrida que escapou de validate_no_overlap),
        # só esta escrita é desfeita, não a transação inteira. Também garante o tudo-ou-nada da série.
        with transaction.atomic():
            serializer.save(professional=professional)
            series = [serializer.instance]
            for start, end in periods[1:]:
                series.append(Appointment.objects.create(**{**data, "professional": professional, "starts_at": start, "ends_at": end}))
    except IntegrityError:
        raise ValidationError(OVERLAP_ERROR)
    serializer.series = series

    if package is not None:
        notify_if_package_low(package)


def update_appointment(serializer):
    with transaction.atomic():
        instance = Appointment.objects.select_for_update().get(pk=serializer.instance.pk)
        serializer.instance = instance
        if instance.status in (Appointment.PENDING, Appointment.CONFIRMED):
            return _update_schedule_and_details(serializer)
        if instance.status in _STARTED_STATUSES:
            return _update_notes_and_price(serializer)
        raise ValidationError({"status": "Consultas canceladas ou recusadas não podem ser editadas: reabra a consulta primeiro."})


def _update_notes_and_price(serializer):
    instance = serializer.instance
    changed = {
        key for key, value in serializer.validated_data.items()
        if key not in _EDITABLE_AFTER_START and getattr(instance, key) != value
    }
    if changed:
        raise ValidationError({"status": "Depois do início do atendimento só as observações e o valor podem ser alterados."})
    serializer.save()


def _update_schedule_and_details(serializer: BaseSerializer) -> None:
    instance = serializer.instance
    validated = serializer.validated_data
    professional = validated.get("professional", instance.professional)
    client = validated.get("client", instance.client)

    validate_ownership(professional, client, validated.get("service", instance.service))
    validate_client_change(instance, client)
    package = validated.get("package", instance.package)
    package = lock_package(package.pk) if package is not None else None
    if "package" in validated:
        validated["package"] = package
    validate_package_ownership(professional, client, package)
    # Um pacote que já era da consulta já reserva a sessão dela: só reconfere saldo ao trocar de pacote.
    if package is not None and package.pk != instance.package_id:
        validate_package(professional, client, package)
    validate_no_overlap(
        professional, validated.get("starts_at", instance.starts_at), validated.get("ends_at", instance.ends_at),
        exclude_id=instance.id,
    )
    try:
        with transaction.atomic():
            schedule_changed = any(
                key in validated and validated[key] != getattr(instance, key) for key in _SCHEDULE_FIELDS
            )
            serializer.save(**(_back_to_pending() if schedule_changed else {}))
    except IntegrityError:
        raise ValidationError(OVERLAP_ERROR)


def _back_to_pending():
    return dict(
        status=Appointment.PENDING, confirmation_digest="", confirmation_expires_at=None,
        confirmation_requested_at=None, confirmation_source="",
    )
