from datetime import datetime, timedelta, timezone as dt_timezone

from django.test import SimpleTestCase

from apps.appointments.models import Appointment
from apps.appointments.services import ALLOWED_TRANSITIONS
from apps.appointments.services.recurrence import series_periods

START = datetime(2027, 1, 31, 13, 0, tzinfo=dt_timezone.utc)  # 10:00 em São Paulo
END = START + timedelta(minutes=50)


class SeriesPeriodsTests(SimpleTestCase):
    def test_without_recurrence_it_is_just_the_appointment(self):
        self.assertEqual(series_periods(START, END, None, 1), [(START, END)])

    def test_weekly_and_biweekly_keep_weekday_and_time(self):
        weekly = series_periods(START, END, "WEEKLY", 3)
        self.assertEqual([start for start, _ in weekly], [START + timedelta(weeks=i) for i in range(3)])
        self.assertTrue(all(end - start == timedelta(minutes=50) for start, end in weekly))
        biweekly = series_periods(START, END, "BIWEEKLY", 3)
        self.assertEqual([start for start, _ in biweekly], [START + timedelta(weeks=2 * i) for i in range(3)])

    def test_monthly_clamps_to_short_months_and_recovers_the_original_day(self):
        days = [(start.month, start.day) for start, _ in series_periods(START, END, "MONTHLY", 3)]
        self.assertEqual(days, [(1, 31), (2, 28), (3, 31)])


class TransitionTableTests(SimpleTestCase):
    """A tabela é a fonte da verdade da máquina de estados: precisa cobrir todos os estados, sem lacuna."""

    ALL_STATUSES = {value for value, _ in Appointment.STATUS_CHOICES}

    def test_every_status_has_a_row_and_every_target_is_a_real_status(self):
        self.assertEqual(set(ALLOWED_TRANSITIONS), self.ALL_STATUSES)
        for source, targets in ALLOWED_TRANSITIONS.items():
            with self.subTest(source=source):
                self.assertTrue(targets <= self.ALL_STATUSES)
                self.assertNotIn(source, targets)  # ninguém transita para si mesmo

    def test_completed_is_final_and_started_states_only_move_forward(self):
        self.assertEqual(ALLOWED_TRANSITIONS[Appointment.COMPLETED], set())
        self.assertEqual(ALLOWED_TRANSITIONS[Appointment.IN_PROGRESS], {Appointment.COMPLETED})
        for released in Appointment.RELEASED_STATUSES:
            self.assertEqual(ALLOWED_TRANSITIONS[released], {Appointment.PENDING, Appointment.CONFIRMED})
