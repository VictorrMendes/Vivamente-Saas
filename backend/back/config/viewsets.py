from typing import NamedTuple

from rest_framework import status, viewsets
from rest_framework.response import Response

from apps.accounts.models import User
from apps.audit.services import log_action

from .mixins import ProfessionalScopedQuerysetMixin
from .responses import envelope


class EnvelopeRetrieveMixin:
    """`retrieve` no envelope padrao {data, meta}. `list` fica por conta da
    paginacao (ja gera {data, pagination})."""

    def retrieve(self, request, *args, **kwargs):
        serializer = self.get_serializer(self.get_object())
        return Response(envelope(serializer.data, request))


class EnvelopeModelViewSet(EnvelopeRetrieveMixin, viewsets.ModelViewSet):
    """ModelViewSet que responde no envelope padrao {data, meta} da API.

    `destroy` continua 204 sem corpo — so retrieve/create/update precisam
    do envelope.
    """

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(
            envelope(serializer.data, request), status=status.HTTP_201_CREATED, headers=headers
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(envelope(serializer.data, request))


class RoleSerializers(NamedTuple):
    """Um serializer para cada papel de quem chama a API."""

    read: type  # leitura, para todos
    admin_write: type  # escrita do ADMIN (informa o profissional dono)
    owner_write: type  # escrita do terapeuta (o profissional dono é sempre ele)


class ProfessionalResourceViewSet(ProfessionalScopedQuerysetMixin, EnvelopeModelViewSet):
    """Recurso que pertence a um profissional (cliente, serviço, pagamento...).

    Cada recurso declara o que é seu:
      - `role_serializers`: os serializers por papel;
      - `audit_resource`: o nome do recurso no log de auditoria;
      - `create_record` (e, se houver regra própria, `update_record`): a regra de negócio.

    O resto é igual para todos e mora aqui: quem vê o quê, qual serializer usar,
    e o log de auditoria de toda escrita.
    """

    role_serializers: RoleSerializers
    audit_resource: str
    read_actions = ("list", "retrieve")

    def get_serializer_class(self):
        serializers = self.role_serializers
        if self.action in self.read_actions:
            return serializers.read
        if getattr(self, "swagger_fake_view", False) or self.request.user.role == User.ADMIN:
            return serializers.admin_write
        return serializers.owner_write

    def create_record(self, serializer):
        raise NotImplementedError

    def update_record(self, serializer):
        serializer.save()

    def perform_create(self, serializer):
        self.create_record(serializer)
        self.audit("create", serializer.instance.id)

    def perform_update(self, serializer):
        self.update_record(serializer)
        self.audit("update", serializer.instance.id)

    def perform_destroy(self, instance):
        self.audit("delete", instance.id)
        instance.delete()

    def audit(self, action, resource_id):
        log_action(self.request.user, action, self.audit_resource, resource_id)
