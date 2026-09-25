from django.db import IntegrityError, transaction
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import APIView

from config.responses import envelope
from config.schema import ProblemSerializer

from . import services
from .internal_auth import HasIdentitySyncScope, ServiceJWTAuthentication
from .models import IdentitySyncRequestLog
from .serializers import (
    IdentitySyncDeleteSerializer,
    IdentitySyncSerializer,
    UserSerializer,
)

_INTERNAL_HEADERS = [
    OpenApiParameter(
        name="Idempotency-Key",
        location=OpenApiParameter.HEADER,
        required=True,
        type=str,
        description="UUID unico do evento, usado para ignorar repeticoes.",
    ),
    OpenApiParameter(
        name="X-Request-Id",
        location=OpenApiParameter.HEADER,
        required=True,
        type=str,
        description="Request id propagado pelo Oauth para correlacao de logs.",
    ),
]


def _require_headers(request):
    idempotency_key = request.headers.get("Idempotency-Key")
    request_id = request.headers.get("X-Request-Id")
    if not idempotency_key:
        raise exceptions.ValidationError("Header Idempotency-Key e obrigatorio.")
    if not request_id:
        raise exceptions.ValidationError("Header X-Request-Id e obrigatorio.")
    return idempotency_key, request_id


def _cached_response(idempotency_key):
    cached = IdentitySyncRequestLog.objects.filter(
        idempotency_key=idempotency_key
    ).first()
    if cached is None:
        return None
    return Response(cached.response_body, status=cached.response_status)


def _idempotent(request, firebase_uid, method, serializer_class, apply):
    """Esqueleto comum do PUT/DELETE: headers, resposta ja gravada para a Idempotency-Key, validacao,
    e `apply(data, request_id) -> (status, body)` na mesma transacao que grava o IdentitySyncRequestLog."""
    idempotency_key, request_id = _require_headers(request)

    cached = _cached_response(idempotency_key)
    if cached is not None:
        return cached

    serializer = serializer_class(data=request.data)
    serializer.is_valid(raise_exception=True)

    try:
        with transaction.atomic():
            status_code, body = apply(serializer.validated_data, request_id)
            IdentitySyncRequestLog.objects.create(
                idempotency_key=idempotency_key,
                firebase_uid=firebase_uid,
                method=method,
                response_status=status_code,
                response_body=body,
            )
    except IntegrityError:
        # Duas requests com a MESMA Idempotency-Key podem passar pelo check de
        # cache antes de qualquer uma commitar (race). A unique constraint em
        # IdentitySyncRequestLog.idempotency_key pega isso na gravacao final -
        # aqui so buscamos a resposta que a vencedora da corrida gravou.
        cached = _cached_response(idempotency_key)
        if cached is None:
            raise
        return cached

    return Response(body, status=status_code)


class IdentityUserSyncView(APIView):
    """API interna, m2m-only, usada pelo Oauth pra manter o User local do
    Back em sincronia com a identidade (Firebase). Nunca e chamada por um
    frontend nem aceita Firebase ID Token - apenas o JWT de servico do Oauth
    (ver internal_auth.py). Deve ficar restrita a rede privada no Traefik
    quando essa infraestrutura existir.
    """

    authentication_classes = [ServiceJWTAuthentication]
    permission_classes = [HasIdentitySyncScope]

    @extend_schema(
        tags=["internal-identity-sync"],
        parameters=_INTERNAL_HEADERS,
        request=IdentitySyncSerializer,
        responses={
            201: UserSerializer,
            200: UserSerializer,
            204: None,
            409: ProblemSerializer,
        },
        description=(
            "Uso exclusivo do servico Oauth (JWT de servico, "
            "scope identity:sync). Cria ou atualiza o User local "
            "pelo firebase_uid de forma idempotente e ordenada por version."
        ),
    )
    def put(self, request, firebase_uid):
        def apply(data, request_id):
            user, status_code = services.apply_identity_put(firebase_uid, data, request_id)
            body = envelope(UserSerializer(user).data, request) if status_code != 204 else None
            return status_code, body

        return _idempotent(request, firebase_uid, "PUT", IdentitySyncSerializer, apply)

    @extend_schema(
        tags=["internal-identity-sync"],
        parameters=_INTERNAL_HEADERS,
        request=IdentitySyncDeleteSerializer,
        responses={200: None, 204: None, 409: ProblemSerializer},
        description=(
            "Uso exclusivo do servico Oauth. Desativa o User local "
            "(nunca apaga fisicamente) de forma idempotente."
        ),
    )
    def delete(self, request, firebase_uid):
        def apply(data, request_id):
            _, status_code = services.apply_identity_delete(firebase_uid, data, request_id)
            return status_code, None

        return _idempotent(request, firebase_uid, "DELETE", IdentitySyncDeleteSerializer, apply)
