"""Confirmação do e-mail da conta."""
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record, record_if_external_service_fails
from apps.auth import emails, services
from apps.auth.models import OauthUser
from apps.auth.serializers import EmailVerifySerializer
from core.responses import success_envelope
from core.schema import SentSerializer, VerifiedSerializer, envelope_of


class EmailVerifyView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=EmailVerifySerializer,
        responses={200: envelope_of(VerifiedSerializer)},
    )
    def post(self, request):
        serializer = EmailVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            email = services.confirm_email_verification(serializer.validated_data["oobCode"])
        except services.FirebaseAuthError as exc:
            raise exceptions.ValidationError(str(exc)) from exc

        record("email_verified", user=OauthUser.objects.filter(email=email).first())
        return Response(success_envelope({"verified": True}))


class EmailResendView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses={200: envelope_of(SentSerializer)})
    def post(self, request):
        with record_if_external_service_fails(request.user, "email_verification_failed"):
            link = services.generate_email_verification_link(request.user.email)
            emails.send_verification_email(request.user.email, link)

        record("email_verification_sent", user=request.user)
        return Response(success_envelope({"sent": True}))
