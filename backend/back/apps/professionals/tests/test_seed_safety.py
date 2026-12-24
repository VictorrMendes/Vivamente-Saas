from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection
from django.test import TransactionTestCase, override_settings

from apps.accounts.models import User
from apps.professionals.management.commands.seed_demo_data import Command


class DemoSeedSafetyTests(TransactionTestCase):
    def setUp(self):
        self.user = User.objects.create(firebase_uid="keep-me", email="keep@example.com", role=User.ADMIN)
        self.database = str(connection.settings_dict["NAME"])

    def run_seed(self, **options):
        call_command("seed_demo_data", stdout=StringIO(), **options)

    @override_settings(DEBUG=False)
    @patch("apps.professionals.management.commands.seed_demo_data.call_command")
    def test_production_refuses_even_with_confirmation(self, flush):
        with self.assertRaises(CommandError):
            self.run_seed(confirm_reset=self.database)
        flush.assert_not_called()
        self.assertEqual(User.objects.get(pk=self.user.pk).firebase_uid, "keep-me")

    @override_settings(DEBUG=True)
    @patch("apps.professionals.management.commands.seed_demo_data.call_command")
    def test_development_requires_exact_database_confirmation(self, flush):
        for confirmation in (None, "wrong-database"):
            with self.subTest(confirmation=confirmation), self.assertRaises(CommandError):
                self.run_seed(confirm_reset=confirmation)
        flush.assert_not_called()
        self.assertEqual(User.objects.count(), 1)

    @override_settings(DEBUG=True)
    def test_failed_seed_rolls_back_real_flush(self):
        with patch.object(Command, "_seed", side_effect=RuntimeError("Falha simulada")):
            with self.assertRaisesRegex(RuntimeError, "Falha simulada"):
                self.run_seed(confirm_reset=self.database)
        self.assertEqual(User.objects.get(pk=self.user.pk).firebase_uid, "keep-me")

    @override_settings(DEBUG=True)
    def test_explicit_reset_commits_flush_and_new_records_together(self):
        def seed(command):
            self.assertTrue(connection.in_atomic_block)
            self.assertEqual(User.objects.count(), 0)
            User.objects.create(firebase_uid="replacement", email="demo@example.com", role=User.ADMIN)
        with patch.object(Command, "_seed", seed):
            self.run_seed(confirm_reset=self.database)
        self.assertEqual(list(User.objects.values_list("firebase_uid", flat=True)), ["replacement"])
