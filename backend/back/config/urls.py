from django.contrib import admin
from django.db import connection
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.accounts.views import FakeTokenView

from .dashboard import DashboardMetricsView


def health(request):
    return JsonResponse({"status": "ok"})


def database_probe(request, status):
    """/health/database e /ready (readiness): verificam dependencias externas (hoje so Postgres;
    quando Redis/broker entrarem no projeto, checar aqui tambem)."""
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
    return JsonResponse({"status": status})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health", health),
    path("api/v1/health/database", database_probe, {"status": "ok"}),
    path("api/v1/ready", database_probe, {"status": "ready"}),
    path("api/v1/dashboard", DashboardMetricsView.as_view()),
    path("api/v1/dashboard/metrics", DashboardMetricsView.as_view()),
    path("api/v1/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.professionals.urls")),
    path("api/v1/", include("apps.services.urls")),
    path("api/v1/", include("apps.leads.urls")),
    path("api/v1/", include("apps.clients.urls")),
    path("api/v1/", include("apps.appointments.urls")),
    path("api/v1/", include("apps.public_profiles.urls")),
    path("api/v1/", include("apps.notifications.urls")),
    path("api/v1/", include("apps.audit.urls")),
    path("api/v1/", include("apps.clinical_records.urls")),
    path("api/v1/", include("apps.packages.urls")),
    path("api/v1/", include("apps.payments.urls")),
    path("api/v1/", include("apps.institutional_requests.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/schema/swagger-ui/", SpectacularSwaggerView.as_view(url_name="schema")),
    # Sempre registrada; FakeTokenView.post() ja recusa (403) fora de DEBUG
    # em tempo de request - registrar condicionalmente aqui (import-time)
    # e fragil sob override_settings(DEBUG=...) em testes.
    path("api/v1/dev/fake-token", FakeTokenView.as_view()),
]
