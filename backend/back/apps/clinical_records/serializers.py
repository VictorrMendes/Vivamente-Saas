import json

from rest_framework import serializers

from config.limits import CLINICAL_BLOCK_MAX, CLINICAL_CONTENT_MAX
from config.mixins import NOT_FOUND

from .models import ClinicalRecord

CLINICAL_RECORD_FIELDS = [
    "id",
    "client",
    "professional",
    "appointment",
    "content",
    "recorded_at",
    "author",
    "created_at",
    "updated_at",
]


class ClinicalRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClinicalRecord
        fields = CLINICAL_RECORD_FIELDS
        read_only_fields = fields


class ClinicalRecordWriteSerializer(serializers.ModelSerializer):
    """Unico serializer de escrita: quem grava e sempre o proprio terapeuta
    responsavel (nunca ADMIN em nome de outro - ver views.IsTherapist),
    entao nao existe variante self/admin aqui como nos outros apps."""

    class Meta:
        model = ClinicalRecord
        fields = CLINICAL_RECORD_FIELDS
        read_only_fields = ["id", "professional", "author", "created_at", "updated_at"]
        extra_kwargs = {
            "content": {"max_length": CLINICAL_CONTENT_MAX},
            "client": {"error_messages": {"does_not_exist": NOT_FOUND}},
            "appointment": {"error_messages": {"does_not_exist": NOT_FOUND}},
        }

    def validate_content(self, value):
        # O conteúdo é o JSON dos 4 blocos (ver frontend lib/clinicalContent.ts) ou texto puro de
        # registros antigos. O limite vale por bloco, sobre o texto digitado: medir o JSON inteiro
        # recusaria nota válida, já que cada quebra de linha ou aspas ocupa 2 caracteres nele.
        try:
            data = json.loads(value)
        except ValueError:
            data = None
        if isinstance(data, dict):
            for key, block in data.items():
                if not isinstance(block, str):
                    raise serializers.ValidationError("Formato de prontuário inválido.")
                if len(block) > CLINICAL_BLOCK_MAX:
                    raise serializers.ValidationError(
                        f"O bloco \"{key}\" pode ter no máximo {CLINICAL_BLOCK_MAX} caracteres."
                    )
        elif len(value) > CLINICAL_BLOCK_MAX:
            raise serializers.ValidationError(f"O texto pode ter no máximo {CLINICAL_BLOCK_MAX} caracteres.")
        return value


class ClinicalRecordPatientSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    total_records = serializers.IntegerField()
    last_recorded_at = serializers.DateTimeField(allow_null=True)
