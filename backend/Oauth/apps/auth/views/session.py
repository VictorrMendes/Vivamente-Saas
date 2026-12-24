"""Entrar, sair, renovar a sessão e consultar quem está logado."""
from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework import exceptions
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record, record_if_external_service_fails
from apps.auth import captcha, services
from apps.auth.authentication import LogoutTokenAuthentication, RefreshCookieAuthentication
from apps.auth.models import OauthUser
from apps.auth.serializers import (
    LoginChallengeSerializer,
    LoginResponseSerializer,
    LoginSerializer,
    LoginVerifySerializer,
    LogoutSerializer,
    RefreshResponseSerializer,
    UserSerializer,
)
from apps.auth.throttles import IpRateThrottle, LoginCodeRateThrottle, RefreshRateThrottle, client_ip
from apps.sessions.models import OauthSession
from core.responses import success_envelope
from core.schema import LoggedOutSerializer, RevokedSerializer, envelope_of

from .cookies import REFRESH_COOKIE_NAME, clear_refresh_cookie, set_refresh_cookie


def _open_session(request: Request, user: OauthUser, ip: str, tokens: dict) -> Response:
    OauthSession.objects.create(
        user=user, user_agent=request.META.get("HTTP_USER_AGENT", ""), ip_address=ip
    )
    record("login", user=user, ip_address=ip)

    response = Response(
        success_envelope(
            {
                "idToken": tokens["idToken"],
                "expiresIn": tokens["expiresIn"],
                "user": {"id": user.firebase_uid, "email": user.email, "role": user.role},
            }
        )
    )
    set_refresh_cookie(response, tokens["refreshToken"])
    return response


class LoginView(APIView):
    """Confere a senha. Com LOGIN_SECOND_FACTOR, envia o código e não abre sessão; sem ele, abre."""

    permission_classes = [AllowAny]
    throttle_classes = [IpRateThrottle]

    @extend_schema(
        request=LoginSerializer,
        responses={200: envelope_of(LoginChallengeSerializer)},
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        password = serializer.validated_data["password"]
        ip = client_ip(request)
        captcha.ensure_human(email, ip, serializer.validated_data["captchaToken"])

        try:
            tokens = services.login_with_password(email, password)
        except services.FirebaseAuthError as exc:
            record("login_failed", ip_address=ip, email=email)
            raise exceptions.AuthenticationFailed(str(exc)) from exc

        try:
            user = OauthUser.objects.get(firebase_uid=tokens["firebase_uid"])
        except OauthUser.DoesNotExist:
            record("login_failed", ip_address=ip, email=email, reason="user_not_mirrored")
            raise exceptions.AuthenticationFailed("E-mail ou senha incorretos.")

        if not user.active:
            raise exceptions.AuthenticationFailed("Conta desativada.")

        if not settings.LOGIN_SECOND_FACTOR:
            return _open_session(request, user, ip, tokens)

        challenge = services.start_login_challenge(user, ip_address=ip)
        return Response(
            success_envelope(
                {"challengeId": str(challenge.token), "expiresIn": int(services.LOGIN_CODE_TTL.total_seconds())}
            )
        )


class LoginVerifyView(APIView):
    """Segunda etapa: com o código certo, abre a sessão."""

    permission_classes = [AllowAny]
    throttle_classes = [LoginCodeRateThrottle]

    @extend_schema(
        request=LoginVerifySerializer,
        responses={200: envelope_of(LoginResponseSerializer)},
    )
    def post(self, request: Request) -> Response:
        serializer = LoginVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ip = client_ip(request)

        user = services.verify_login_challenge(
            serializer.validated_data["challengeId"], serializer.validated_data["code"], ip_address=ip
        )
        with record_if_external_service_fails(user, "login_session_failed"):
            tokens = services.sign_in_after_second_factor(user.firebase_uid)

        return _open_session(request, user, ip, tokens)


class LogoutView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = [LogoutTokenAuthentication]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        clear_refresh_cookie(response)  # sai mesmo com o token expirado ou recusado
        return response

    @extend_schema(
        request=LogoutSerializer,
        responses={200: envelope_of(LoggedOutSerializer)},
    )
    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if serializer.validated_data["allDevices"]:
            if not request.user or not request.user.is_authenticated:
                raise exceptions.NotAuthenticated("Autentique-se para encerrar as sessões de outros dispositivos.")
            with record_if_external_service_fails(request.user, "logout_all_devices_failed"):
                services.revoke_refresh_tokens(request.user.firebase_uid)

        record("logout", user=request.user, ip_address=client_ip(request))
        return Response(success_envelope({"loggedOut": True}))


class RefreshView(APIView):
    permission_classes = [AllowAny]
    # A credencial aqui é o cookie: nada de validar Bearer (e a chamada ao Firebase) antes do limite.
    authentication_classes = [RefreshCookieAuthentication]
    throttle_classes = [RefreshRateThrottle]

    @extend_schema(
        request=None,
        responses={200: envelope_of(RefreshResponseSerializer)},
    )
    def post(self, request):
        refresh_token = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if not refresh_token:
            raise exceptions.AuthenticationFailed("Sem sessão para renovar.")

        try:
            tokens = services.refresh_id_token(refresh_token)
        except services.FirebaseAuthError as exc:
            raise exceptions.AuthenticationFailed(str(exc)) from exc

        if not OauthUser.objects.filter(firebase_uid=tokens["firebase_uid"], active=True).exists():
            raise exceptions.AuthenticationFailed("Conta desativada ou removida.")

        response = Response(success_envelope({"idToken": tokens["idToken"], "expiresIn": tokens["expiresIn"]}))
        # A Firebase rotaciona o refresh token a cada uso: o cookie precisa ser reemitido com o
        # novo valor, senão a próxima renovação falha.
        set_refresh_cookie(response, tokens["refreshToken"])
        return response


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: envelope_of(UserSerializer)})
    def get(self, request):
        return Response(
            success_envelope(
                {
                    "id": request.user.firebase_uid,
                    "email": request.user.email,
                    "role": request.user.role,
                    "active": request.user.active,
                }
            )
        )


class TokenRevokeView(APIView):
    @extend_schema(request=None, responses={200: envelope_of(RevokedSerializer)})
    def post(self, request):
        with record_if_external_service_fails(request.user, "token_revoke_failed"):
            services.revoke_refresh_tokens(request.user.firebase_uid)

        record("token_revoked", user=request.user)
        return Response(success_envelope({"revoked": True}))
