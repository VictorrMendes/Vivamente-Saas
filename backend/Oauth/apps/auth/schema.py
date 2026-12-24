from drf_spectacular.extensions import OpenApiAuthenticationExtension


class FirebaseTokenAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = "apps.auth.authentication.FirebaseTokenAuthentication"
    name = "FirebaseAuth"

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "Firebase ID Token",
            "description": (
                "Token obtido em POST /oauth/v1/login/verify ou "
                "POST /oauth/v1/refresh. Envie como "
                "'Authorization: Bearer <idToken>'."
            ),
        }


class LogoutTokenAuthenticationScheme(FirebaseTokenAuthenticationScheme):
    target_class = "apps.auth.authentication.LogoutTokenAuthentication"
    name = "FirebaseLogoutAuth"


class RefreshCookieAuthenticationScheme(OpenApiAuthenticationExtension):
    target_class = "apps.auth.authentication.RefreshCookieAuthentication"
    name = "RefreshCookie"

    def get_security_definition(self, auto_schema):
        return {
            "type": "apiKey",
            "in": "cookie",
            "name": "refresh_token",
            "description": "Cookie httpOnly emitido em POST /oauth/v1/login/verify; enviado pelo navegador com credentials.",
        }
