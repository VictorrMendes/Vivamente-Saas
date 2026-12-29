import firebase_admin
from django.conf import settings
from firebase_admin import credentials

_app = None

# Menor que o limite do Gunicorn: Firebase lento vira erro, não worker morto.
HTTP_TIMEOUT_SECONDS = 10


def get_firebase_app():
    global _app

    if _app is None:
        cert = credentials.Certificate(settings.FIREBASE_CREDENTIALS_PATH)
        _app = firebase_admin.initialize_app(cert, {"httpTimeout": HTTP_TIMEOUT_SECONDS})

    return _app
