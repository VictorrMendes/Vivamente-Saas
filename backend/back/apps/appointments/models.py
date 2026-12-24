from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import DateTimeRangeField, RangeOperators
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Func

from apps.clients.models import Client
from apps.professionals.models import Professional
from apps.services.models import Service


class TsTzRange(Func):
    function = "TSTZRANGE"
    output_field = DateTimeRangeField()


class AvailabilitySlot(models.Model):
    professional = models.ForeignKey(
        Professional, on_delete=models.CASCADE, related_name="availability_slots"
    )
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    is_blocked = models.BooleanField(default=False)

    class Meta:
        db_table = "availability_slots"
        ordering = ["starts_at"]
        indexes = [
            models.Index(fields=["professional", "starts_at"], name="idx_availability_prof_time")
        ]

    def __str__(self):
        return f"{self.professional_id}: {self.starts_at} - {self.ends_at}"


class Appointment(models.Model):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"
    DECLINED = "DECLINED"
    IN_PROGRESS = "IN_PROGRESS"
    NO_SHOW = "NO_SHOW"
    RELEASED_STATUSES = (CANCELLED, DECLINED)
    STATUS_CHOICES = [
        (PENDING, "Pendente"),
        (CONFIRMED, "Confirmado"),
        (CANCELLED, "Cancelado"),
        (COMPLETED, "Concluído"),
        (DECLINED, "Recusado"),
        (IN_PROGRESS, "Em atendimento"),
        (NO_SHOW, "Faltou"),
    ]

    ONLINE = "ONLINE"
    IN_PERSON = "IN_PERSON"
    HYBRID = "HYBRID"
    MODALITY_CHOICES = [(ONLINE, "Online"), (IN_PERSON, "Presencial"), (HYBRID, "Híbrido")]

    professional = models.ForeignKey(Professional, on_delete=models.CASCADE, related_name="appointments")
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="appointments")
    service = models.ForeignKey(
        Service, on_delete=models.SET_NULL, null=True, blank=True, related_name="appointments"
    )
    # Referencia por string pra evitar import circular: apps.packages.models
    # nao importa Appointment (ver comentario la sobre used_sessions).
    package = models.ForeignKey(
        "packages.Package", on_delete=models.SET_NULL, null=True, blank=True, related_name="appointments"
    )
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=PENDING)
    modality = models.CharField(max_length=20, choices=MODALITY_CHOICES, blank=True, default="")
    call_link = models.URLField(blank=True, default="")
    price = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    confirmation_requested_at = models.DateTimeField(null=True, blank=True)
    confirmation_source = models.CharField(max_length=20, blank=True, default="")
    # Only the digest is persisted; the bearer link is never part of the serializers.
    confirmation_digest = models.CharField(max_length=64, blank=True, default="", db_index=True)
    confirmation_expires_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "appointments"
        ordering = ["-starts_at"]
        indexes = [
            models.Index(fields=["professional", "starts_at"], name="idx_appointments_prof_time")
        ]
        constraints = [
            # Garantia no banco (nao so no serializer/services.py) contra
            # 2 agendamentos sobrepostos do mesmo profissional. Exclui
            # CANCELLED da checagem via `condition`. Precisa da extensao
            # btree_gist (ver migration) pra combinar igualdade de FK com
            # overlap de range no mesmo indice GiST.
            ExclusionConstraint(
                name="exclude_overlapping_appointments",
                expressions=[
                    ("professional", RangeOperators.EQUAL),
                    (TsTzRange("starts_at", "ends_at"), RangeOperators.OVERLAPS),
                ],
                condition=~models.Q(status__in=["CANCELLED", "DECLINED"]),
            ),
            models.CheckConstraint(condition=models.Q(price__gte=0), name="appointments_price_not_negative"),
        ]

    def __str__(self):
        return f"{self.client_id} @ {self.starts_at}"
