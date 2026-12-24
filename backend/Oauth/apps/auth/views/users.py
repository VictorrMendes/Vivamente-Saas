"""Gestão de contas (somente ADMIN): criar, listar, ativar/desativar, excluir e trocar o papel."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics, serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from apps.audit.services import record, record_if_external_service_fails
from apps.auth import back_sync, services
from apps.auth.models import IdentitySyncOutbox, OauthUser
from apps.auth.permissions import IsAdmin
from apps.auth.serializers import (
    RegisterSerializer,
    RoleUpdateSerializer,
    UserActiveUpdateSerializer,
    UserSerializer,
)
from core.pagination import OauthPageNumberPagination
from core.responses import success_envelope
from core.schema import envelope_of

ROLES = ["ADMIN", "THERAPIST"]


def _register_user(request_data):
    serializer = RegisterSerializer(data=request_data)
    serializer.is_valid(raise_exception=True)

    # services.create_user já enfileira o evento de sync com o Back, na mesma transação
    # que cria o OauthUser (ver apps/auth/services.py).
    user = services.create_user(**serializer.validated_data)
    return Response(success_envelope(UserSerializer(user).data), status=status.HTTP_201_CREATED)


class RegisterView(APIView):
    permission_classes = [IsAdmin]
    throttle_classes = [UserRateThrottle]

    @extend_schema(request=RegisterSerializer, responses={201: envelope_of(UserSerializer)})
    def post(self, request):
        return _register_user(request.data)


class UserListView(generics.ListAPIView):
    queryset = OauthUser.objects.all().order_by("id")
    serializer_class = UserSerializer
    pagination_class = OauthPageNumberPagination
    permission_classes = [IsAdmin]

    @extend_schema(request=RegisterSerializer, responses={201: envelope_of(UserSerializer)})
    def post(self, request):
        return _register_user(request.data)


class UserDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: envelope_of(UserSerializer)})
    def get(self, request, user_id):
        user = get_object_or_404(OauthUser, firebase_uid=user_id)
        return Response(success_envelope(UserSerializer(user).data))

    @extend_schema(
        request=UserActiveUpdateSerializer,
        responses={200: envelope_of(UserSerializer)},
    )
    def patch(self, request: Request, user_id: str) -> Response:
        user = get_object_or_404(OauthUser, firebase_uid=user_id)
        serializer = UserActiveUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        active = serializer.validated_data["active"]

        # A auditoria de falha fica fora da transação, senão o rollback a apagaria.
        with record_if_external_service_fails(user, "user_active_change_failed", active=active), transaction.atomic():
            if not active:
                services.ensure_admin_remains(request.user, user)
            services.set_user_disabled(user.firebase_uid, disabled=not active)
            if not active:
                services.revoke_refresh_tokens(user.firebase_uid)
            user.active = active
            user.save(update_fields=["active"])
            back_sync.enqueue_identity_event(user, IdentitySyncOutbox.PUT)

        record("user_reactivated" if user.active else "user_deactivated", user=user)
        return Response(success_envelope(UserSerializer(user).data))

    @extend_schema(responses={204: None})
    def delete(self, request: Request, user_id: str) -> Response:
        user = get_object_or_404(OauthUser, firebase_uid=user_id)

        with record_if_external_service_fails(user, "user_delete_failed"), transaction.atomic():
            services.ensure_admin_remains(request.user, user)
            services.delete_user(user.firebase_uid)
            record("user_deleted", user=user, email=user.email, firebase_uid=user.firebase_uid)
            back_sync.enqueue_identity_event(user, IdentitySyncOutbox.DELETE, persist_version=False)
            user.delete()

        return Response(status=status.HTTP_204_NO_CONTENT)


class RoleListView(APIView):
    @extend_schema(responses={200: inline_serializer(
        name="RoleListEnvelope",
        fields={
            "data": serializers.ListField(child=serializers.ChoiceField(choices=ROLES)),
            "meta": serializers.DictField(),
        },
    )})
    def get(self, request):
        return Response(success_envelope(ROLES))


class UserRoleUpdateView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        request=RoleUpdateSerializer,
        responses={200: envelope_of(UserSerializer)},
    )
    def patch(self, request: Request, user_id: str) -> Response:
        serializer = RoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        role = serializer.validated_data["role"]

        user = get_object_or_404(OauthUser, firebase_uid=user_id)

        with record_if_external_service_fails(user, "role_change_failed"), transaction.atomic():
            if role != "ADMIN":
                services.ensure_admin_remains(request.user, user)
            services.set_user_role(user.firebase_uid, role)
            user.role = role
            user.save(update_fields=["role"])
            back_sync.enqueue_identity_event(user, IdentitySyncOutbox.PUT)

        record("role_changed", user=user, role=role)
        return Response(success_envelope(UserSerializer(user).data))
