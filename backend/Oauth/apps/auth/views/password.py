"""Recuperação de senha."""
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record, record_if_external_service_fails
from apps.auth import captcha, emails, services
from apps.auth.models import OauthUser
from apps.auth.permissions import IsAdmin
from apps.auth.serializers import PasswordForgotSerializer, PasswordResetSerializer
from apps.auth.throttles import IpRateThrottle, client_ip
from core.responses import success_envelope
from core.schema import ResetSerializer, SentSerializer, envelope_of


class PasswordForgotView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [IpRateThrottle]

    @extend_schema(
        request=PasswordForgotSerializer,
        responses={200: envelope_of(SentSerializer)},
    )
    def post(self, request):
        serializer = PasswordForgotSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        # ADMIN logado envia o link de acesso a outra pessoa (telas Usuários e Institucional).
        if not IsAdmin().has_permission(request, self):
            captcha.ensure_human(email, client_ip(request), serializer.validated_data["captchaToken"])

        # Responde igual exista a conta ou não (não revela quais e-mails estão cadastrados).
        user = OauthUser.objects.filter(email=email).first()
        if user is not None:
            with record_if_external_service_fails(user, "password_reset_request_failed"):
                link = services.generate_password_reset_link(email)
                emails.send_password_reset_email(email, link)
            record("password_reset_requested", user=user)

        return Response(success_envelope({"sent": True}))


class PasswordResetView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=PasswordResetSerializer,
        responses={200: envelope_of(ResetSerializer)},
    )
    def post(self, request):
        serializer = PasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            email = services.confirm_password_reset(
                serializer.validated_data["token"], serializer.validated_data["newPassword"]
            )
        except services.FirebaseAuthError as exc:
            raise exceptions.ValidationError(str(exc)) from exc

        record("password_reset", user=OauthUser.objects.filter(email=email).first())
        return Response(success_envelope({"reset": True}))
