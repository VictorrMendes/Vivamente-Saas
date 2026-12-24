import threading
from datetime import timedelta

from django.db import connection
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import User
from apps.appointments import services
from apps.appointments.models import Appointment
from apps.appointments.serializers import AppointmentSelfWriteSerializer
from apps.clients.models import Client
from apps.packages.models import Package
from apps.professionals.models import Professional


class PackageCapacityConcurrencyTests(TransactionTestCase):
    """Different time slots must still compete for the same last package session."""

    def setUp(self):
        self.user = User.objects.create(firebase_uid="capacity", email="capacity@example.com", role=User.THERAPIST)
        self.professional = Professional.objects.create(user=self.user, slug="capacity", full_name="T")
        self.client_record = Client.objects.create(professional=self.professional, name="P")
        self.package = Package.objects.create(professional=self.professional, client=self.client_record,
            name="Uma sessão", total_sessions=1, total_value=100, start_date=timezone.localdate())
        self.start = timezone.now() + timedelta(days=2)
        self.cancelled = self.appointment(0, Appointment.CANCELLED, self.package)

    def appointment(self, days, status, package=None):
        start = self.start + timedelta(days=days)
        return Appointment.objects.create(professional=self.professional, client=self.client_record,
            starts_at=start, ends_at=start + timedelta(minutes=50), status=status, package=package)

    def compete(self, other):
        barrier = threading.Barrier(2, timeout=10)
        errors, successes = [], []

        def attempt(operation):
            try:
                # Bound a regression involving deadlocks instead of hanging the suite.
                with connection.cursor() as cursor:
                    cursor.execute("SET lock_timeout = '5s'")
                barrier.wait()
                operation()
                successes.append(True)
            except Exception as exc:
                errors.append(exc)
            finally:
                connection.close()

        def reopen():
            services.transition_status(Appointment.objects.get(pk=self.cancelled.pk), Appointment.PENDING)

        threads = [threading.Thread(target=attempt, args=(operation,)) for operation in (reopen, other)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=20)
        self.assertFalse(any(thread.is_alive() for thread in threads), "Operação concorrente não terminou")
        self.assertEqual(len(successes), 1, repr(errors))
        self.assertEqual(len(errors), 1, repr(errors))
        self.assertIsInstance(errors[0], ValidationError)
        self.assertIn("package", errors[0].detail)
        self.assertEqual((self.package.used_sessions, self.package.remaining_sessions), (1, 0))

    def test_two_reopens_cannot_reserve_the_last_session_twice(self):
        other = self.appointment(1, Appointment.DECLINED, self.package)
        self.compete(lambda: services.transition_status(Appointment.objects.get(pk=other.pk), Appointment.CONFIRMED))

    def test_reopen_and_create_share_the_capacity_lock(self):
        def create():
            start = self.start + timedelta(days=1)
            serializer = AppointmentSelfWriteSerializer(data={"client": self.client_record.pk,
                "package": self.package.pk, "starts_at": start, "ends_at": start + timedelta(minutes=50)})
            serializer.is_valid(raise_exception=True)
            services.create_appointment(self.user, serializer)
        self.compete(create)

    def test_reopen_and_package_assignment_share_the_capacity_lock(self):
        other = self.appointment(1, Appointment.PENDING)

        def assign():
            serializer = AppointmentSelfWriteSerializer(instance=Appointment.objects.get(pk=other.pk),
                data={"package": self.package.pk}, partial=True)
            serializer.is_valid(raise_exception=True)
            services.update_appointment(serializer)
        self.compete(assign)
