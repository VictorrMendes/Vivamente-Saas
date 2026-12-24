from rest_framework import serializers

from config.limits import DESCRIPTION_MAX
from config.serializers import OwnerWriteMixin

from .models import Service


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = [
            "id",
            "professional",
            "name",
            "description",
            "duration_minutes",
            "price",
            "modality",
            "created_at",
        ]
        read_only_fields = fields


class ServiceWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = [
            "id",
            "professional",
            "name",
            "description",
            "duration_minutes",
            "price",
            "modality",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
        extra_kwargs = {"description": {"max_length": DESCRIPTION_MAX}}


class ServiceSelfWriteSerializer(OwnerWriteMixin, ServiceWriteSerializer):
    pass
