from rest_framework.exceptions import APIException


class ExternalServiceError(Exception):
    """Falha de comunicacao com um servico externo (Firebase, Resend, etc)."""


class CaptchaRequired(APIException):
    """O pedido precisa de um captcha; a resposta leva a chave pública do widget."""

    status_code = 403
    default_detail = "Confirme que você não é um robô."
    default_code = "captcha_required"

    def __init__(self, site_key: str) -> None:
        super().__init__()
        self.site_key = site_key
