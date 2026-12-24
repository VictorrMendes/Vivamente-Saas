from rest_framework.throttling import SimpleRateThrottle


class RefreshRateThrottle(SimpleRateThrottle):
    """Limite por IP do refresh: cada chamada com cookie dispara uma ida ao Firebase,
    então o limite vale antes de qualquer autenticação e independe de Bearer enviado."""

    scope = "refresh"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class IpRateThrottle(RefreshRateThrottle):
    """Login e "esqueci a senha": conta por IP mesmo com um Bearer válido junto.
    O AnonRateThrottle do DRF não conta requisição autenticada."""

    scope = "anon"


class LoginCodeRateThrottle(RefreshRateThrottle):
    """Tentativas de código por IP, separadas das de senha: errar um código não bloqueia o login."""

    scope = "login_code"
