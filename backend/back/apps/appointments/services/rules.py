"""Regras de negócio compartilhadas por criar, editar e mudar o status de uma consulta."""
from django.db.models import Exists, OuterRef
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.notifications.models import Notification
from apps.packages.models import Package

from apps.clients.models import Client

from ..models import Appointment, AvailabilitySlot

OVERLAP_ERROR = {"starts_at": "Já existe um agendamento nesse horário para este profissional."}


def validate_ownership(professional, client, service):
    if client and client.professional_id != professional.id:
        raise ValidationError({"client": "Cliente não pertence a este profissional."})
    if service and service.professional_id != professional.id:
        raise ValidationError({"service": "Serviço não pertence a este profissional."})


def validate_client_change(appointment: Appointment, client: Client) -> None:
    # Prontuário e cobrança guardam o paciente: trocá-lo na consulta deixaria os dois no paciente anterior.
    if client == appointment.client:
        return
    if hasattr(appointment, "clinical_record") or hasattr(appointment, "payment"):
        raise ValidationError(
            {"client": "Esta consulta já tem prontuário ou cobrança: crie uma nova consulta para outro paciente."}
        )


def validate_package_ownership(professional, client, package):
    if package is None:
        return
    if package.professional_id != professional.id:
        raise ValidationError({"package": "Pacote não pertence a este profissional."})
    if package.client_id != client.id:
        raise ValidationError({"package": "Pacote não pertence a este cliente."})


def validate_package(professional, client, package):
    """O pacote pode receber mais uma sessão? (dono, ativo, dentro da validade e com saldo)"""
    if package is None:
        return
    validate_package_ownership(professional, client, package)
    if package.status != Package.ACTIVE:
        raise ValidationError({"package": "Pacote não está ativo."})
    if package.is_expired():
        raise ValidationError({"package": "Pacote expirado."})
    if package.remaining_sessions <= 0:
        raise ValidationError({"package": "Pacote sem sessões restantes."})


def lock_package(package_id):
    """Todo caminho que reserva uma sessão segura este bloqueio até a escrita ser confirmada."""
    if package_id is None:
        return None
    package = Package.objects.select_for_update().filter(pk=package_id).first()
    if package is None:
        raise ValidationError({"package": "Pacote não encontrado."})
    return package


def notify_if_package_low(package):
    package.refresh_from_db()
    if package.status == Package.ACTIVE and package.remaining_sessions <= 1:
        Notification.objects.create(
            user=package.professional.user,
            title="Pacote quase no fim",
            body=f'O pacote "{package.name}" tem {package.remaining_sessions} sessão(ões) restante(s).',
        )


def validate_no_overlap(professional, starts_at, ends_at, exclude_id=None):
    conflicts = Appointment.objects.filter(
        professional=professional, starts_at__lt=ends_at, ends_at__gt=starts_at
    ).exclude(status__in=Appointment.RELEASED_STATUSES)
    if exclude_id is not None:
        conflicts = conflicts.exclude(id=exclude_id)
    if conflicts.exists():
        raise ValidationError(OVERLAP_ERROR)


def free_slots(professional):
    """Horários públicos: não bloqueados, no futuro e sem nenhuma consulta ativa sobreposta."""
    conflicting_appointment = Appointment.objects.filter(
        professional=professional,
        starts_at__lt=OuterRef("ends_at"),
        ends_at__gt=OuterRef("starts_at"),
    ).exclude(status__in=Appointment.RELEASED_STATUSES)

    return (
        AvailabilitySlot.objects.filter(professional=professional, is_blocked=False, starts_at__gte=timezone.now())
        .annotate(has_conflict=Exists(conflicting_appointment))
        .filter(has_conflict=False)
        .order_by("starts_at")
    )
