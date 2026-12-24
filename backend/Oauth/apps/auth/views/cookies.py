"""Cookie de refresh: nunca legível por JS (mitiga roubo do refresh token via XSS; o idToken continua
em memória no front, de vida curta). O caminho é restrito ao endpoint de refresh: o cookie nunca vai
nas outras rotas do Oauth."""
from django.conf import settings

REFRESH_COOKIE_NAME = "refresh_token"
REFRESH_COOKIE_PATH = "/oauth/v1/refresh"


def set_refresh_cookie(response, value):
    response.set_cookie(
        REFRESH_COOKIE_NAME, value, max_age=settings.REFRESH_COOKIE_MAX_AGE,
        httponly=True, secure=True, samesite="Lax", path=REFRESH_COOKIE_PATH,
    )


def clear_refresh_cookie(response):
    response.delete_cookie(REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH, samesite="Lax")
    response.cookies[REFRESH_COOKIE_NAME]["secure"] = True
    response.cookies[REFRESH_COOKIE_NAME]["httponly"] = True
