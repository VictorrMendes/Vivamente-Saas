import time

import jwt
from django.conf import settings

DEV_TOKEN_ISSUER = "vivamente-back-dev"
DEV_TOKEN_TTL_SECONDS = 24 * 60 * 60  # o mesmo que a Plataforma assume para a sessão de dev


def create_dev_token(uid, email, role):
    now = int(time.time())
    payload = {
        "uid": uid, "email": email, "role": role, "iss": DEV_TOKEN_ISSUER,
        "iat": now, "exp": now + DEV_TOKEN_TTL_SECONDS,
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")


def decode_dev_token(token):
    try:
        return jwt.decode(
            token, settings.SECRET_KEY, algorithms=["HS256"],
            issuer=DEV_TOKEN_ISSUER, options={"require": ["exp", "iat", "iss"]},
        )
    except jwt.PyJWTError:
        return None
