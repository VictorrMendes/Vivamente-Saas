from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from apps.audit.models import OauthAuditLog
from apps.auth.models import IdentitySyncOutbox, OauthUser
from core.exceptions import ExternalServiceError


class AdminGuardTests(TestCase):
    """Ninguém se tranca para fora, e o sistema nunca fica sem administrador ativo."""

    def setUp(self):
        self.admin = OauthUser.objects.create(firebase_uid="admin-1", email="adm@x.com", role="ADMIN")
        self.other = OauthUser.objects.create(firebase_uid="admin-2", email="adm2@x.com", role="ADMIN")
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION="Bearer fake-token")
        self.firebase = {}
        for name in ("set_user_disabled", "revoke_refresh_tokens", "set_user_role", "delete_user"):
            patcher = patch(f"apps.auth.services.{name}")
            self.firebase[name] = patcher.start()
            self.addCleanup(patcher.stop)
        token = patch("apps.auth.services.verify_id_token", return_value={"uid": self.admin.firebase_uid, "vm_2fa": True})
        token.start()
        self.addCleanup(token.stop)

    def _calls(self, target):
        url = f"/oauth/v1/users/{target.firebase_uid}"
        return {
            "desativar": lambda: self.client.patch(url, {"active": False}, format="json"),
            "rebaixar": lambda: self.client.patch(f"{url}/role", {"role": "THERAPIST"}, format="json"),
            "excluir": lambda: self.client.delete(url),
        }

    def _assert_untouched(self, user):
        user.refresh_from_db()
        self.assertEqual((user.active, user.role), (True, "ADMIN"))
        for mock in self.firebase.values():
            mock.assert_not_called()
        self.assertFalse(IdentitySyncOutbox.objects.exists())

    def test_admin_cannot_lock_themselves_out(self):
        for label, call in self._calls(self.admin).items():
            with self.subTest(label):
                response = call()
                self.assertEqual(response.status_code, 403)
                self.assertIn("própria conta", response.data["detail"])
                self._assert_untouched(self.admin)

    def test_admin_demoted_during_the_request_cannot_remove_the_other_one(self):
        # Dois administradores se desativando ao mesmo tempo: quem chega depois já não é administrador.
        def lost_admin_after_authentication(*args, **kwargs):
            OauthUser.objects.filter(pk=self.admin.pk).update(active=False)
            return OauthUser.objects.get(pk=self.other.pk)

        for label, call in self._calls(self.other).items():
            with self.subTest(label):
                OauthUser.objects.filter(pk=self.admin.pk).update(active=True)
                with patch("apps.auth.views.users.get_object_or_404", lost_admin_after_authentication):
                    response = call()
                self.assertEqual(response.status_code, 403)
                self._assert_untouched(self.other)

    def test_admin_can_still_deactivate_another_admin(self):
        response = self._calls(self.other)["desativar"]()
        self.assertEqual(response.status_code, 200)
        self.other.refresh_from_db()
        self.assertFalse(self.other.active)

    def test_firebase_failure_changes_nothing_and_is_audited(self):
        self.firebase["set_user_disabled"].side_effect = ExternalServiceError("fora do ar")
        response = self._calls(self.other)["desativar"]()
        self.assertEqual(response.status_code, 502)
        self.other.refresh_from_db()
        self.assertTrue(self.other.active)
        self.assertTrue(OauthAuditLog.objects.filter(event="user_active_change_failed").exists())
