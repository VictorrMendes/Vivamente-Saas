from config.viewsets import ProfessionalResourceViewSet, RoleSerializers

from . import services
from .models import Client
from .serializers import ClientSelfWriteSerializer, ClientSerializer, ClientWriteSerializer


class ClientViewSet(ProfessionalResourceViewSet):
    queryset = Client.objects.select_related("professional", "lead")
    role_serializers = RoleSerializers(
        read=ClientSerializer, admin_write=ClientWriteSerializer, owner_write=ClientSelfWriteSerializer
    )
    audit_resource = "client"
    filterset_fields = ["professional"]
    search_fields = ["name"]
    ordering_fields = ["name", "created_at"]

    def create_record(self, serializer):
        services.create_client(self.request.user, serializer)
