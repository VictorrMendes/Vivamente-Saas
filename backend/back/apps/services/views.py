from config.viewsets import ProfessionalResourceViewSet, RoleSerializers

from . import services
from .models import Service
from .serializers import ServiceSelfWriteSerializer, ServiceSerializer, ServiceWriteSerializer


class ServiceViewSet(ProfessionalResourceViewSet):
    queryset = Service.objects.select_related("professional")
    role_serializers = RoleSerializers(
        read=ServiceSerializer, admin_write=ServiceWriteSerializer, owner_write=ServiceSelfWriteSerializer
    )
    audit_resource = "service"
    filterset_fields = ["modality", "professional"]
    ordering_fields = ["name", "price", "created_at"]

    def create_record(self, serializer):
        services.create_service(self.request.user, serializer)
