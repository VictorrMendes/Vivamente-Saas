from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.audit.services import log_action
from apps.clients.serializers import ClientSerializer
from config.responses import envelope
from config.viewsets import ProfessionalResourceViewSet, RoleSerializers

from . import services
from .models import Lead
from .serializers import (
    LeadSelfWriteSerializer,
    LeadSerializer,
    LeadStatusSerializer,
    LeadWriteSerializer,
    PublicAppointmentRequestSerializer,
)


class LeadViewSet(ProfessionalResourceViewSet):
    queryset = Lead.objects.select_related("professional", "service")
    role_serializers = RoleSerializers(
        read=LeadSerializer, admin_write=LeadWriteSerializer, owner_write=LeadSelfWriteSerializer
    )
    audit_resource = "lead"
    filterset_fields = ["status", "professional"]
    search_fields = ["name"]
    ordering_fields = ["created_at", "status"]

    def create_record(self, serializer):
        services.create_lead(self.request.user, serializer)

    def update_record(self, serializer):
        services.update_lead(serializer)

    @extend_schema(request=LeadStatusSerializer, responses=LeadSerializer)
    @action(detail=True, methods=["patch"], url_path="status")
    def set_status(self, request, pk=None):
        lead = self.get_object()
        serializer = LeadStatusSerializer(lead, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_action(request.user, "status_change", "lead", lead.id, {"status": lead.status})
        return Response(envelope(LeadSerializer(lead).data, request))

    @extend_schema(request=None, responses={201: ClientSerializer})
    @action(detail=True, methods=["post"])
    def convert(self, request, pk=None):
        lead = self.get_object()
        client = services.convert_to_client(request.user, lead)
        return Response(envelope(ClientSerializer(client).data, request), status=201)


class PublicAppointmentRequestView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public-appointment-requests"

    @extend_schema(request=PublicAppointmentRequestSerializer, responses={201: inline_serializer(
        "PublicAppointmentRequestResult", fields={
            "id": serializers.IntegerField(),
            "status": serializers.ChoiceField(choices=Lead.STATUS_CHOICES),
        },
    )})
    def post(self, request):
        serializer = PublicAppointmentRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        lead = serializer.save()
        services.notify_professional_of_new_lead(lead)
        # Confirmacao minima: nao ecoa telefone/email/mensagem que o
        # proprio cliente acabou de enviar (achado de auditoria).
        return Response(envelope({"id": lead.id, "status": lead.status}, request), status=201)
