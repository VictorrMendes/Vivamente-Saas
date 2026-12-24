import base64
import binascii
import re

from django.core.exceptions import ValidationError
from django.core.validators import URLValidator

from config.limits import PHOTO_DATA_URL_MAX, PHOTO_URL_MAX

# Rotas estáticas da loja e nomes destinados ao catálogo/institucional.
RESERVED_PUBLIC_SLUGS = frozenset({
    "contato", "sobre", "privacidade", "termos", "terapeutas",
    "profissionais", "para-terapeutas", "api", "admin", "_next",
})


def validate_public_slug(value):
    if value.casefold() in RESERVED_PUBLIC_SLUGS:
        raise ValidationError("Este endereço é reservado. Escolha outro slug.")


# --- Foto de perfil ------------------------------------------------------------------------
# A Plataforma reduz a imagem no navegador (JPEG, até 480x600) e envia como data URL; também
# aceitamos um endereço http(s) externo. O Back não confia no navegador: confere o formato,
# o tamanho e os primeiros bytes do arquivo. SVG e GIF ficam de fora de propósito (script/peso).
# ponytail: guardar a imagem no próprio registro serve enquanto o catálogo é pequeno (cada
# card leva a foto inline); trocar por armazenamento de arquivos + URL quando o deploy existir.
_DATA_URL_RE = re.compile(r"^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$")
_MAGIC = {
    "jpeg": lambda raw: raw.startswith(b"\xff\xd8\xff"),
    "png": lambda raw: raw.startswith(b"\x89PNG\r\n\x1a\n"),
    "webp": lambda raw: raw[:4] == b"RIFF" and raw[8:12] == b"WEBP",
}
_URL_VALIDATOR = URLValidator(schemes=["http", "https"])


def validate_photo_url(value):
    if not value:
        return
    if not value.startswith("data:"):
        if len(value) > PHOTO_URL_MAX:
            raise ValidationError(f"O endereço da foto pode ter no máximo {PHOTO_URL_MAX} caracteres.")
        _URL_VALIDATOR(value)
        return
    if len(value) > PHOTO_DATA_URL_MAX:
        raise ValidationError("A foto é grande demais (limite de cerca de 120 KB). Reduza a imagem.")
    match = _DATA_URL_RE.match(value)
    if not match:
        raise ValidationError("Formato de imagem inválido. Use JPEG, PNG ou WebP.")
    try:
        raw = base64.b64decode(match.group(2), validate=True)
    except (binascii.Error, ValueError):
        raise ValidationError("Imagem corrompida.")
    if not _MAGIC[match.group(1)](raw):
        raise ValidationError("O arquivo não é uma imagem do tipo informado.")


# --- Desenho do terapeuta -------------------------------------------------------------------
# Guardamos so as escolhas; o desenho e as cores ficam em frontend/design/avatar.js (ADR 0004).
# Cada numero e a posicao na lista de opcoes de la: mudou a quantidade la, mude aqui.
AVATAR_OPTIONS = {"hair": 5, "beard": 2, "skin": 6, "hair_color": 6, "outfit": 6, "chair": 4}


def validate_avatar(value: object) -> None:
    if value is None:
        return
    if not isinstance(value, dict) or value.keys() != AVATAR_OPTIONS.keys():
        raise ValidationError("Escolha cabelo, barba, pele, cor do cabelo, roupa e poltrona.")
    # type() e nao isinstance(): True e um int e passaria como escolha 1.
    if not all(type(value[key]) is int and 0 <= value[key] < total for key, total in AVATAR_OPTIONS.items()):
        raise ValidationError("Uma das escolhas do desenho não existe.")
