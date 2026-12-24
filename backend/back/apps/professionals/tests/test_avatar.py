from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from apps.accounts.models import User
from apps.professionals.models import Professional
from apps.professionals.validators import validate_avatar
from tests.base import AuthenticatedAPITestCase

DRAWING = {"hair": 1, "beard": 1, "skin": 2, "hair_color": 0, "outfit": 3, "chair": 1}


class ValidateAvatarTests(SimpleTestCase):
    def test_accepts_no_drawing_and_every_limit_of_each_choice(self):
        validate_avatar(None)
        validate_avatar(dict.fromkeys(DRAWING, 0))
        validate_avatar({"hair": 4, "beard": 1, "skin": 5, "hair_color": 5, "outfit": 5, "chair": 3})

    def test_rejects_anything_that_is_not_a_complete_known_choice(self):
        for value in (
            {},
            [],
            "",
            0,
            {"hair": 1},
            {**DRAWING, "extra": 1},
            {**DRAWING, "hair": 5},
            {**DRAWING, "beard": 2},
            {**DRAWING, "beard": False},
            {key: value for key, value in DRAWING.items() if key != "beard"},
            {**DRAWING, "skin": -1},
            {**DRAWING, "chair": "1"},
            {**DRAWING, "chair": 1.0},
            {**DRAWING, "outfit": True},
            {**DRAWING, "outfit": None},
        ):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                validate_avatar(value)


class AvatarEndpointTests(AuthenticatedAPITestCase):
    def setUp(self):
        self.user = User.objects.create(firebase_uid="ther-avatar", email="a@teste.com", role=User.THERAPIST)
        self.prof = Professional.objects.create(
            user=self.user, slug="terapeuta-desenho", full_name="Desenho", is_public=True
        )
        self.url = f"/api/v1/professionals/{self.prof.pk}/public-profile"
        self.login(self.user)

    def public(self):
        return self.client.get("/api/v1/public/professionals/terapeuta-desenho").json()["data"]

    def test_profile_starts_without_drawing(self):
        self.assertIsNone(self.public()["avatar"])

    def test_therapist_chooses_a_drawing_and_both_public_routes_serve_it(self):
        response = self.client.patch(self.url, {"avatar": DRAWING}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.public()["avatar"], DRAWING)
        listed = self.client.get("/api/v1/public/professionals").json()["data"]
        self.assertEqual(listed[0]["avatar"], DRAWING)
        own = self.client.get(f"/api/v1/professionals/{self.prof.pk}").json()["data"]
        self.assertEqual(own["avatar"], DRAWING)

    def test_therapist_removes_the_drawing(self):
        Professional.objects.filter(pk=self.prof.pk).update(avatar=DRAWING)
        response = self.client.patch(self.url, {"avatar": None}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(self.public()["avatar"])

    def test_invalid_drawing_is_refused_on_every_write_route(self):
        bad = {**DRAWING, "hair": "<svg onload=alert(1)>"}
        for url in (self.url, f"/api/v1/professionals/{self.prof.pk}"):
            for value in (bad, {}):
                with self.subTest(url=url, value=value):
                    response = self.client.patch(url, {"avatar": value}, format="json")
                    self.assertEqual(response.status_code, 400)
        self.prof.refresh_from_db()
        self.assertIsNone(self.prof.avatar)

    def test_another_therapist_cannot_change_the_drawing(self):
        other = User.objects.create(firebase_uid="ther-other", email="o@teste.com", role=User.THERAPIST)
        Professional.objects.create(user=other, slug="outro", full_name="Outro")
        self.login(other)
        response = self.client.patch(self.url, {"avatar": DRAWING}, format="json")
        self.assertIn(response.status_code, (403, 404))
        self.prof.refresh_from_db()
        self.assertIsNone(self.prof.avatar)
