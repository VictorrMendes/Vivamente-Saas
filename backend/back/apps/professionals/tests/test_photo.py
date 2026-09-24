import base64

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from apps.accounts.models import User
from apps.professionals.models import Professional
from apps.professionals.validators import validate_photo_url
from config.limits import PHOTO_DATA_URL_MAX
from tests.base import AuthenticatedAPITestCase

JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
WEBP = b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 64


def data_url(kind, raw):
    return f"data:image/{kind};base64," + base64.b64encode(raw).decode()


class PhotoValidatorTests(SimpleTestCase):
    def test_accepts_empty_https_and_real_images(self):
        for value in ("", "https://cdn.example.com/a.jpg", data_url("jpeg", JPEG), data_url("png", PNG), data_url("webp", WEBP)):
            with self.subTest(value=value[:30]):
                validate_photo_url(value)

    def test_rejects_dangerous_or_malformed_values(self):
        cases = {
            "svg com script": "data:image/svg+xml;base64," + base64.b64encode(b"<svg onload=alert(1)>").decode(),
            "html disfarçado": "data:text/html;base64," + base64.b64encode(b"<script>1</script>").decode(),
            "gif": "data:image/gif;base64," + base64.b64encode(b"GIF89a").decode(),
            "tipo declarado mente (png dizendo jpeg)": data_url("jpeg", PNG),
            "bytes que não são imagem": data_url("png", b"nao sou imagem"),
            "base64 inválido": "data:image/png;base64,@@@@",
            "javascript": "javascript:alert(1)",
            "ftp": "ftp://example.com/a.png",
            "sem esquema": "example.com/a.png",
            "endereço enorme": "https://example.com/" + "a" * 600,
        }
        for name, value in cases.items():
            with self.subTest(name=name), self.assertRaises(ValidationError):
                validate_photo_url(value)

    def test_size_ceiling(self):
        prefix = "data:image/jpeg;base64,"
        body_len = (PHOTO_DATA_URL_MAX - len(prefix)) // 4 * 4  # base64 vem em blocos de 4
        ok = prefix + base64.b64encode(JPEG + b"\x00" * (body_len // 4 * 3 - len(JPEG))).decode()
        self.assertLessEqual(len(ok), PHOTO_DATA_URL_MAX)
        validate_photo_url(ok)
        with self.assertRaises(ValidationError):
            validate_photo_url(ok + "AAAA")


class PhotoEndpointTests(AuthenticatedAPITestCase):
    def setUp(self):
        self.user = User.objects.create(firebase_uid="ther-photo", email="p@teste.com", role=User.THERAPIST)
        self.prof = Professional.objects.create(user=self.user, slug="terapeuta-foto", full_name="Foto")
        self.url = f"/api/v1/professionals/{self.prof.pk}/public-profile"
        self.login(self.user)

    def test_therapist_saves_a_reduced_photo_and_the_public_profile_serves_it(self):
        photo = data_url("jpeg", JPEG)
        self.assertEqual(self.client.patch(self.url, {"photo_url": photo}, format="json").status_code, 200)
        Professional.objects.filter(pk=self.prof.pk).update(is_public=True)
        public = self.client.get("/api/v1/public/professionals/terapeuta-foto").json()
        self.assertEqual(public["data"]["photo_url"], photo)

    def test_endpoint_rejects_non_image_payloads(self):
        bad = "data:image/svg+xml;base64," + base64.b64encode(b"<svg onload=alert(1)>").decode()
        response = self.client.patch(self.url, {"photo_url": bad}, format="json")
        self.assertEqual(response.status_code, 400)
        self.prof.refresh_from_db()
        self.assertEqual(self.prof.photo_url, "")
