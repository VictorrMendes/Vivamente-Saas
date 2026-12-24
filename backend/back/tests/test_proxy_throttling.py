from django.conf import settings
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient


class ProxyThrottleTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()

    def test_rotating_forwarded_header_does_not_bypass_public_limit(self):
        self.assertEqual(settings.REST_FRAMEWORK.get("NUM_PROXIES"), 0)
        codes = [self.client.get("/api/v1/public/professionals", REMOTE_ADDR="192.0.2.10",
                 HTTP_X_FORWARDED_FOR=f"198.51.100.{i}").status_code for i in range(31)]
        self.assertEqual(codes, [200] * 30 + [429])
        self.assertEqual(self.client.get("/api/v1/public/professionals", REMOTE_ADDR="192.0.2.11").status_code, 200)

    @override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK, "NUM_PROXIES": 1})
    def test_configured_proxy_uses_rightmost_address_ignoring_spoofed_prefix(self):
        codes = [self.client.get("/api/v1/public/professionals", REMOTE_ADDR="192.0.2.1",
                 HTTP_X_FORWARDED_FOR=f"198.51.100.{i}, 203.0.113.8").status_code for i in range(31)]
        self.assertEqual(codes, [200] * 30 + [429])
        self.assertEqual(self.client.get("/api/v1/public/professionals", REMOTE_ADDR="192.0.2.1",
                         HTTP_X_FORWARDED_FOR="203.0.113.9").status_code, 200)
