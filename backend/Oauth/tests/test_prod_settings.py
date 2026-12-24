import tempfile

from django.test import SimpleTestCase

from config.settings._secrets_check import collect_configuration_errors


class CollectConfigurationErrorsTests(SimpleTestCase):
    def test_flags_insecure_default_secret_key(self):
        with tempfile.NamedTemporaryFile() as tmp_file:
            errors = collect_configuration_errors(
                secret_key="changeme",
                firebase_web_api_key="real-key",
                resend_api_key="real-key",
                turnstile_site_key="real-key",
                turnstile_secret_key="real-key",
                firebase_credentials_path=tmp_file.name,
            )

        self.assertEqual(len(errors), 1)
        self.assertIn("DJANGO_SECRET_KEY", errors[0])

    def test_flags_empty_value(self):
        with tempfile.NamedTemporaryFile() as tmp_file:
            errors = collect_configuration_errors(
                secret_key="real-secret",
                firebase_web_api_key="",
                resend_api_key="real-key",
                turnstile_site_key="real-key",
                turnstile_secret_key="real-key",
                firebase_credentials_path=tmp_file.name,
            )

        self.assertEqual(len(errors), 1)

    def test_flags_missing_credentials_file(self):
        errors = collect_configuration_errors(
            secret_key="real-secret",
            firebase_web_api_key="real-key",
            resend_api_key="real-key",
            turnstile_site_key="real-key",
            turnstile_secret_key="real-key",
            firebase_credentials_path="/nao/existe/arquivo.json",
        )

        self.assertEqual(len(errors), 1)

    def test_passes_when_everything_is_set(self):
        with tempfile.NamedTemporaryFile() as tmp_file:
            errors = collect_configuration_errors(
                secret_key="real-secret",
                firebase_web_api_key="real-key",
                resend_api_key="real-key",
                turnstile_site_key="real-key",
                turnstile_secret_key="real-key",
                firebase_credentials_path=tmp_file.name,
            )

        self.assertEqual(errors, [])

    def test_flags_missing_turnstile_keys(self):
        with tempfile.NamedTemporaryFile() as tmp_file:
            errors = collect_configuration_errors(
                secret_key="real-secret",
                firebase_web_api_key="real-key",
                resend_api_key="real-key",
                turnstile_site_key="",
                turnstile_secret_key="changeme",
                firebase_credentials_path=tmp_file.name,
            )

        self.assertEqual([e.split()[0] for e in errors], ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"])
