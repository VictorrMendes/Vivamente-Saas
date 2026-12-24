from django.db import models

from apps.accounts.models import User
from .validators import validate_avatar, validate_photo_url, validate_public_slug


class Specialty(models.Model):
    name = models.CharField(max_length=120, unique=True)

    class Meta:
        db_table = "specialties"
        verbose_name_plural = "specialties"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Professional(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="professional")
    slug = models.SlugField(max_length=140, unique=True, validators=[validate_public_slug])
    full_name = models.CharField(max_length=200)
    bio = models.TextField(blank=True)
    photo_url = models.TextField(blank=True, validators=[validate_photo_url])
    avatar = models.JSONField(null=True, blank=True, validators=[validate_avatar])
    registration = models.CharField(max_length=50, blank=True)
    is_public = models.BooleanField(default=False)
    specialties = models.ManyToManyField(
        Specialty, related_name="professionals", blank=True, db_table="professional_specialties"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "professionals"
        ordering = ["-created_at"]

    def __str__(self):
        return self.full_name
