from django.db.models import Count, F, Max, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from apps.accounts.models import User
from apps.audit.services import log_action
from apps.audit.models import AuditLog
from apps.clients.models import Client
from config.responses import envelope
from config.viewsets import EnvelopeModelViewSet

from . import services
from .models import ClinicalRecord
from .serializers import (
    ClinicalRecordPatientSerializer,
    ClinicalRecordSerializer,
    ClinicalRecordWriteSerializer,
)


class IsTherapist(BasePermission):
    """Prontuario nunca tem bypass de ADMIN (politica clinica) - diferente
    de todo o resto do sistema, aqui a permissao ja barra o papel inteiro,
    nao so filtra o queryset."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == User.THERAPIST)


class ClinicalRecordViewSet(EnvelopeModelViewSet):
    permission_classes = [IsTherapist]
    queryset = ClinicalRecord.objects.select_related("client", "professional", "appointment", "author")
    filterset_fields = ["client", "appointment"]
    ordering_fields = ["recorded_at", "created_at"]
    ordering = ["-recorded_at", "-id"]

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        records = list(page if page is not None else queryset)
        data = self.get_serializer(records, many=True).data
        # Uma entrada por registro efetivamente devolvido, sem conteúdo clínico.
        # bulk_create evita uma consulta de escrita por item da página.
        AuditLog.objects.bulk_create([
            AuditLog(
                user=request.user, action="view", resource="clinical_record",
                resource_id=str(record.id), metadata={"client_id": record.client_id},
            )
            for record in records
        ])
        if page is not None:
            return self.get_paginated_response(data)
        return Response(envelope(data, request))

    @extend_schema(
        parameters=[OpenApiParameter("search", str, description="Parte do nome do paciente.")],
        responses=ClinicalRecordPatientSerializer(many=True),
        filters=False,
    )
    @action(detail=False, filter_backends=[])
    def patients(self, request):
        """Pacientes do terapeuta com a data do último registro. Não devolve conteúdo
        clínico, por isso não gera entrada de "view" na auditoria."""
        own = Q(clinical_records__professional__user=request.user)
        queryset = (
            Client.objects.filter(professional__user=request.user)
            .annotate(
                total_records=Count("clinical_records", filter=own),
                last_recorded_at=Max("clinical_records__recorded_at", filter=own),
            )
            .order_by(F("last_recorded_at").desc(nulls_last=True), "name", "id")
        )
        if search := request.query_params.get("search", "").strip():
            queryset = queryset.filter(name__icontains=search)
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(ClinicalRecordPatientSerializer(page, many=True).data)

    def get_queryset(self):
        queryset = super().get_queryset()
        if getattr(self, "swagger_fake_view", False):
            return queryset.none()
        # Isolamento proprio (nao ProfessionalScopedQuerysetMixin): so o
        # terapeuta responsavel, nunca ADMIN.
        return queryset.filter(professional__user=self.request.user)

    def get_serializer_class(self):
        if self.action in ("list", "retrieve"):
            return ClinicalRecordSerializer
        return ClinicalRecordWriteSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        log_action(request.user, "view", "clinical_record", instance.id, {"client_id": instance.client_id})
        serializer = self.get_serializer(instance)
        return Response(envelope(serializer.data, request))

    def perform_create(self, serializer):
        services.create_clinical_record(self.request.user, serializer)
        log_action(
            self.request.user, "create", "clinical_record", serializer.instance.id,
            {"client_id": serializer.instance.client_id},
        )

    def perform_update(self, serializer):
        services.update_clinical_record(serializer)
        log_action(
            self.request.user, "update", "clinical_record", serializer.instance.id,
            {"client_id": serializer.instance.client_id},
        )

    def perform_destroy(self, instance):
        log_action(self.request.user, "delete", "clinical_record", instance.id, {"client_id": instance.client_id})
        instance.delete()
