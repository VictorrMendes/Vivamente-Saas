import django_filters

from .models import Appointment


class AppointmentFilter(django_filters.FilterSet):
    """Além de status/profissional/cliente: período pela data local da consulta (inclusive nas pontas).

    A agenda pede um mês por vez; sem isto cada carga baixaria o histórico inteiro."""

    starts_from = django_filters.DateFilter(field_name="starts_at", lookup_expr="date__gte")
    starts_to = django_filters.DateFilter(field_name="starts_at", lookup_expr="date__lte")

    class Meta:
        model = Appointment
        fields = ["status", "professional", "client"]
