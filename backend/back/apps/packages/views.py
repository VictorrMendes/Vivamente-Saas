from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.audit.services import log_action
from config.responses import envelope
from config.viewsets import ProfessionalResourceViewSet, RoleSerializers

from . import services
from .models import Package, PackagePlan
from .serializers import (
    AssignPlanSerializer,
    PackagePlanSelfWriteSerializer,
    PackagePlanSerializer,
    PackagePlanWriteSerializer,
    PackageSelfWriteSerializer,
    PackageSerializer,
    PackageWriteSerializer,
)


class PackageViewSet(ProfessionalResourceViewSet):
    queryset = Package.objects.select_related("professional", "client")
    role_serializers = RoleSerializers(
        read=PackageSerializer, admin_write=PackageWriteSerializer, owner_write=PackageSelfWriteSerializer
    )
    audit_resource = "package"
    filterset_fields = ["client", "status"]
    ordering_fields = ["created_at", "start_date"]

    def create_record(self, serializer):
        services.create_package(self.request.user, serializer)

    def update_record(self, serializer):
        services.update_package(serializer)

    @extend_schema(request=AssignPlanSerializer, responses={201: PackageSerializer})
    @action(detail=False, methods=["post"])
    def assign(self, request):
        """Atribui um plano do catálogo a um cliente (cria o pacote dele)."""
        serializer = AssignPlanSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        package = services.assign_plan(
            request.user, serializer.validated_data["client"], serializer.validated_data["plan"],
            serializer.validated_data.get("start_date"),
        )
        log_action(request.user, "assign_plan", "package", package.id)
        return Response(envelope(PackageSerializer(package).data, request), status=http_status.HTTP_201_CREATED)


class PackagePlanViewSet(ProfessionalResourceViewSet):
    """Catálogo de planos (modelos de pacote) do profissional."""

    queryset = PackagePlan.objects.select_related("professional", "service")
    role_serializers = RoleSerializers(
        read=PackagePlanSerializer, admin_write=PackagePlanWriteSerializer, owner_write=PackagePlanSelfWriteSerializer
    )
    audit_resource = "package_plan"
    filterset_fields = ["service"]
    ordering_fields = ["name", "created_at", "total_value"]

    def create_record(self, serializer):
        services.create_plan(self.request.user, serializer)

    def update_record(self, serializer):
        services.update_plan(serializer)
