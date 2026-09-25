from unittest.mock import MagicMock

from django.test import SimpleTestCase
from rest_framework.exceptions import NotFound, ValidationError

from apps.accounts.models import User
from apps.professionals.models import Specialty
from config.exceptions import rfc9457_exception_handler
from tests.base import AuthenticatedAPITestCase


class UnhandledExceptionContractTests(SimpleTestCase):
    """Achado da auditoria: excecoes nao mapeadas pelo DRF nao podiam vazar
    HTML/traceback. Testa o exception handler diretamente (sem precisar
    forcar uma view real a quebrar)."""

    def test_unhandled_exception_becomes_rfc9457_500(self):
        request = MagicMock()
        request.request_id = "req_test123"
        response = rfc9457_exception_handler(ZeroDivisionError("segredo interno"), {"request": request})
        self.assertEqual(response.status_code, 500)
        self.assertEqual(set(response.data.keys()), {"type", "title", "status", "detail", "request_id"})
        self.assertEqual(response.data["request_id"], "req_test123")
        self.assertEqual(response.data["status"], 500)
        self.assertNotIn("segredo interno", response.data["detail"])

    def test_unhandled_exception_does_not_log_sensitive_message_or_traceback(self):
        with self.assertLogs("api.errors", level="ERROR") as captured:
            rfc9457_exception_handler(ValueError("conteudo-clinico-sigiloso"), {})
        self.assertNotIn("conteudo-clinico-sigiloso", str(captured.output))
        self.assertIsNone(captured.records[0].exc_info)
        self.assertIn("ValueError", captured.output[0])


class ErrorContractTests(AuthenticatedAPITestCase):
    """docs/back.md secao 5: todo erro segue RFC 9457. Isso e um contrato
    usado pela API inteira (config/exceptions.py) e nunca era testado
    diretamente, so incidentalmente via response.status_code nos outros
    testes."""

    def setUp(self):
        self.admin = User.objects.create(firebase_uid="admin-1", email="admin@teste.com", role=User.ADMIN)
        self.login(self.admin)

    def test_not_found_error_shape(self):
        response = self.client.get("/api/v1/professionals/999999")
        self.assertEqual(response.status_code, 404)
        body = response.json()
        self.assertEqual(
            set(body.keys()), {"type", "title", "status", "detail", "request_id"}
        )
        self.assertEqual(body["status"], 404)
        self.assertEqual(body["title"], "Not Found")
        self.assertTrue(body["type"].endswith("/errors/not-found"))
        self.assertTrue(body["request_id"].startswith("req_"))

    def test_validation_error_shape(self):
        response = self.client.post("/api/v1/specialties", {}, format="json")
        self.assertEqual(response.status_code, 400)
        body = response.json()
        self.assertEqual(
            set(body.keys()), {"type", "title", "status", "detail", "request_id"}
        )
        self.assertEqual(body["status"], 400)
        self.assertIn("name", body["detail"])

    def test_validation_detail_is_field_and_plain_message_not_python_repr(self):
        response = self.client.post("/api/v1/specialties", {"name": ""}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "name: Este campo pode não estar em branco.")


class DetailFormatTests(SimpleTestCase):
    def _detail(self, exc):
        return rfc9457_exception_handler(exc, {"request": None}).data["detail"]

    def test_field_errors_keep_only_the_messages(self):
        exc = ValidationError({"content": ['O bloco "evolucao" pode ter no máximo 50000 caracteres.'],
                               "items": [{"price": ["Valor inválido."]}], "non_field_errors": ["Conflito."]})
        self.assertEqual(self._detail(exc), 'content: O bloco "evolucao" pode ter no máximo 50000 caracteres.; '
                                            "items: Valor inválido.; non_field_errors: Conflito.")

    def test_list_of_field_errors_keeps_only_the_messages(self):
        # many=True / ListSerializer: lista de dicts no nível raiz.
        exc = ValidationError([{"price": ["Valor inválido."]}, {}, {"name": ["Obrigatório."]}])
        self.assertEqual(self._detail(exc), "Valor inválido.; Obrigatório.")
        self.assertEqual(self._detail(ValidationError(["Conflito.", "Outro."])), "Conflito.; Outro.")

    def test_non_validation_detail_is_unchanged(self):
        self.assertEqual(self._detail(NotFound("Profissional não encontrado.")), "Profissional não encontrado.")


class PaginationContractTests(AuthenticatedAPITestCase):
    """docs/back.md secao 5: toda listagem responde {data, pagination:
    {page, per_page, total, total_pages}}. Contrato cross-cutting
    (config/pagination.py) nunca testado diretamente."""

    def setUp(self):
        self.admin = User.objects.create(firebase_uid="admin-1", email="admin@teste.com", role=User.ADMIN)
        self.login(self.admin)
        for i in range(3):
            Specialty.objects.create(name=f"Especialidade {i}")

    def test_list_response_has_pagination_shape(self):
        response = self.client.get("/api/v1/specialties")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(set(body.keys()), {"data", "pagination"})
        self.assertEqual(
            set(body["pagination"].keys()), {"page", "per_page", "total", "total_pages"}
        )
        self.assertEqual(body["pagination"]["page"], 1)
        self.assertEqual(body["pagination"]["total"], 3)

    def test_per_page_query_param_limits_page_size(self):
        response = self.client.get("/api/v1/specialties?per_page=2")
        body = response.json()
        self.assertEqual(len(body["data"]), 2)
        self.assertEqual(body["pagination"]["per_page"], 2)
        self.assertEqual(body["pagination"]["total_pages"], 2)
