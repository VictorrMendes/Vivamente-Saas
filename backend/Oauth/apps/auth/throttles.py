from rest_framework.throttling import SimpleRateThrottle


class RefreshRateThrottle(SimpleRateThrottle):
    """Limite por IP do refresh: cada chamada com cookie dispara uma ida ao Firebase,
    então o limite vale antes de qualquer autenticação e independe de Bearer enviado."""

    scope = "refresh"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}
