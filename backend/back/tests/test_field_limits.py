import json

from django.test import SimpleTestCase

from apps.appointments.serializers import AppointmentWriteSerializer
from apps.clients.serializers import ClientWriteSerializer
from apps.clinical_records.serializers import ClinicalRecordWriteSerializer
from apps.institutional_requests.serializers import InstitutionalRequestPublicCreateSerializer
from apps.leads.serializers import LeadWriteSerializer, PublicAppointmentRequestSerializer
from apps.packages.serializers import PackagePlanWriteSerializer, PackageWriteSerializer
from apps.payments.serializers import PaymentWriteSerializer
from apps.professionals.serializers import ProfessionalWriteSerializer
from apps.services.serializers import ServiceWriteSerializer
from config import limits

# (serializer, campo de texto livre, limite): estourar o limite tem que dar erro nesse campo,
# no limite exato não pode dar (a validação é por campo, então erros de outros campos não contam).
CASES = [
    (LeadWriteSerializer, "message", limits.MESSAGE_MAX),
    (PublicAppointmentRequestSerializer, "message", limits.MESSAGE_MAX),
    (InstitutionalRequestPublicCreateSerializer, "message", limits.MESSAGE_MAX),
    (ClientWriteSerializer, "administrative_notes", limits.NOTES_MAX),
    (AppointmentWriteSerializer, "notes", limits.NOTES_MAX),
    (PackageWriteSerializer, "notes", limits.NOTES_MAX),
    (PackagePlanWriteSerializer, "description", limits.DESCRIPTION_MAX),
    (ServiceWriteSerializer, "description", limits.DESCRIPTION_MAX),
    (PaymentWriteSerializer, "description", limits.PAYMENT_DESCRIPTION_MAX),
    (ProfessionalWriteSerializer, "bio", limits.BIO_MAX),
]


class TextFieldLimitTests(SimpleTestCase):
    def test_free_text_fields_reject_oversized_input(self):
        for serializer_class, field, limit in CASES:
            with self.subTest(serializer=serializer_class.__name__, field=field):
                too_long = serializer_class(data={field: "x" * (limit + 1)})
                too_long.is_valid()
                self.assertIn(field, too_long.errors)

                exact = serializer_class(data={field: "x" * limit})
                exact.is_valid()
                self.assertNotIn(field, exact.errors)


class ClinicalContentLimitTests(SimpleTestCase):
    """O limite do prontuário vale por bloco, sobre o texto digitado, e não sobre o JSON gravado."""

    @staticmethod
    def _errors(content):
        serializer = ClinicalRecordWriteSerializer(data={"content": content})
        serializer.is_valid()
        return serializer.errors

    def test_four_full_blocks_full_of_line_breaks_are_accepted(self):
        block = chr(10) * limits.CLINICAL_BLOCK_MAX  # pior caso comum: cada quebra vira 2 caracteres no JSON
        self.assertEqual(len(block), limits.CLINICAL_BLOCK_MAX)
        content = json.dumps({key: block for key in ("evolucao", "pontosImportantes", "anotacoesCorriqueiras", "pontosAtencao")})
        self.assertGreater(len(content), 250_000)  # o JSON passa do teto antigo, e não pode ser recusado
        self.assertNotIn("content", self._errors(content))

    def test_a_block_over_the_limit_is_rejected_with_its_name(self):
        errors = self._errors(json.dumps({"evolucao": "x" * (limits.CLINICAL_BLOCK_MAX + 1)}))
        self.assertIn("evolucao", str(errors["content"]))

    def test_legacy_plain_text_and_absolute_ceiling(self):
        self.assertNotIn("content", self._errors("x" * limits.CLINICAL_BLOCK_MAX))
        self.assertIn("content", self._errors("x" * (limits.CLINICAL_BLOCK_MAX + 1)))
        self.assertIn("content", self._errors("x" * (limits.CLINICAL_CONTENT_MAX + 1)))

    def test_non_text_blocks_are_rejected(self):
        self.assertIn("content", self._errors(json.dumps({"evolucao": {"a": 1}})))
