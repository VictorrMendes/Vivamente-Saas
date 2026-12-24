"""Máquina de estados da consulta.

Três tabelas dizem tudo: para onde cada estado pode ir (ALLOWED_TRANSITIONS), o que se confere antes de
entrar em certo estado (_ENTRY_GUARDS) e o que se grava ao entrar (_ENTRY_EFFECTS). `transition_status`
só aplica as três, na ordem. Estado novo ou regra nova = uma linha em uma das tabelas.
"""
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ..models import Appointment
from .rules import OVERLAP_ERROR, lock_package, validate_no_overlap, validate_package

ALLOWED_TRANSITIONS = {
    Appointment.PENDING: {Appointment.CONFIRMED, Appointment.CANCELLED, Appointment.DECLINED},
    # O paciente pode mudar de ideia: confirmada volta a pendente; cancelada/recusada
    # são reabertas (pendente ou já confirmada), revalidando horário e pacote.
    Appointment.CONFIRMED: {
        Appointment.PENDING, Appointment.IN_PROGRESS, Appointment.COMPLETED, Appointment.CANCELLED, Appointment.NO_SHOW,
    },
    # Falta marcada por engano: volta a confirmada (o horário e a sessão nunca foram liberados).
    Appointment.NO_SHOW: {Appointment.CONFIRMED},
    Appointment.IN_PROGRESS: {Appointment.COMPLETED},
    Appointment.DECLINED: {Appointment.PENDING, Appointment.CONFIRMED},
    Appointment.CANCELLED: {Appointment.PENDING, Appointment.CONFIRMED},
    Appointment.COMPLETED: set(),
}


# --- Guardas: o que precisa ser verdade para entrar no estado ---------------------------------------

def _guard_no_show(appointment):
    if appointment.status != Appointment.CONFIRMED:
        raise ValidationError({"status": (
            "A falta só pode ser registrada em consulta confirmada: ela consome a sessão do pacote, "
            "então o paciente precisa ter confirmado. Sem confirmação, cancele a consulta."
        )})
    if appointment.starts_at > timezone.now():
        raise ValidationError({"status": "A falta só pode ser registrada depois do horário da consulta."})


_ENTRY_GUARDS = {Appointment.NO_SHOW: _guard_no_show}


# --- Efeitos: o que se grava ao entrar no estado (devolvem os campos alterados) ---------------------

def _stamp_started(appointment):
    appointment.started_at = timezone.now()
    return ["started_at"]


def _stamp_finished(appointment):
    appointment.finished_at = timezone.now()
    return ["finished_at"]


def _confirmed_by_professional(appointment):
    appointment.confirmation_source = "PROFESSIONAL"
    return ["confirmation_source"]


def _clear_confirmation(appointment):
    appointment.confirmation_source = ""
    appointment.confirmation_requested_at = None
    return ["confirmation_source", "confirmation_requested_at"]


_ENTRY_EFFECTS = {
    Appointment.IN_PROGRESS: _stamp_started,
    Appointment.COMPLETED: _stamp_finished,
    Appointment.CONFIRMED: _confirmed_by_professional,
    Appointment.PENDING: _clear_confirmation,
}


@transaction.atomic
def transition_status(appointment, new_status):
    locked = Appointment.objects.select_for_update().get(pk=appointment.pk)
    # O objeto que a view entregou pode ser anterior a outra alteração já confirmada.
    appointment.refresh_from_db()
    if new_status == Appointment.IN_PROGRESS and locked.status == Appointment.IN_PROGRESS:
        return appointment  # iniciar de novo é idempotente: mantém o horário de início
    appointment.status = locked.status

    _check_allowed(appointment, new_status)
    if appointment.status in Appointment.RELEASED_STATUSES:
        _check_still_available(appointment)

    appointment.status = new_status
    # Qualquer mudança de estado invalida o link de confirmação já enviado ao paciente.
    appointment.confirmation_digest = ""
    appointment.confirmation_expires_at = None
    fields = ["status", "confirmation_digest", "confirmation_expires_at"]
    # Desfazer falta só devolve o status: não é uma nova confirmação (mantém quem confirmou).
    effect = None if locked.status == Appointment.NO_SHOW else _ENTRY_EFFECTS.get(new_status)
    if effect:
        fields += effect(appointment)
    try:
        with transaction.atomic():
            appointment.save(update_fields=fields)
    except IntegrityError:
        raise ValidationError(OVERLAP_ERROR)
    return appointment


def _check_allowed(appointment, new_status):
    guard = _ENTRY_GUARDS.get(new_status)
    if guard:
        guard(appointment)
    if new_status not in ALLOWED_TRANSITIONS.get(appointment.status, set()):
        raise ValidationError({"status": f"Não é possível ir de {appointment.status} para {new_status}."})


def _check_still_available(appointment):
    """Cancelada/recusada não ocupava horário nem sessão: reabrir precisa de vaga de novo."""
    validate_no_overlap(appointment.professional, appointment.starts_at, appointment.ends_at, exclude_id=appointment.id)
    validate_package(appointment.professional, appointment.client, lock_package(appointment.package_id))
