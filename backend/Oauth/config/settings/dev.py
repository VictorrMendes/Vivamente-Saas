from .base import *  # noqa: F401,F403

DEBUG = True
ALLOWED_HOSTS = ["*"]

# Chaves de teste públicas da Cloudflare (sempre aprovam); produção exige as reais.
TURNSTILE_SITE_KEY = TURNSTILE_SITE_KEY or "1x00000000000000000000AA"  # noqa: F405
TURNSTILE_SECRET_KEY = TURNSTILE_SECRET_KEY or "1x0000000000000000000000000000000AA"  # noqa: F405
