from django.test import SimpleTestCase

from apps.appointments.serializers import (
    AppointmentSelfWriteSerializer,
    AppointmentSerializer,
    AppointmentWriteSerializer,
    AvailabilitySlotSelfWriteSerializer,
    AvailabilitySlotSerializer,
    AvailabilitySlotWriteSerializer,
)
from apps.clients.serializers import ClientSelfWriteSerializer, ClientSerializer, ClientWriteSerializer
from apps.leads.serializers import LeadSelfWriteSerializer, LeadSerializer, LeadWriteSerializer
from apps.packages.serializers import (
    PackagePlanSelfWriteSerializer,
    PackagePlanSerializer,
    PackagePlanWriteSerializer,
    PackageSelfWriteSerializer,
    PackageSerializer,
    PackageWriteSerializer,
)
from apps.payments.serializers import PaymentSelfWriteSerializer, PaymentSerializer, PaymentWriteSerializer
from apps.services.serializers import ServiceSelfWriteSerializer, ServiceSerializer, ServiceWriteSerializer

# (leitura, escrita do ADMIN, escrita do terapeuta dono) de cada recurso do profissional
ROLES = [
    (ClientSerializer, ClientWriteSerializer, ClientSelfWriteSerializer),
    (ServiceSerializer, ServiceWriteSerializer, ServiceSelfWriteSerializer),
    (PaymentSerializer, PaymentWriteSerializer, PaymentSelfWriteSerializer),
    (LeadSerializer, LeadWriteSerializer, LeadSelfWriteSerializer),
    (PackageSerializer, PackageWriteSerializer, PackageSelfWriteSerializer),
    (PackagePlanSerializer, PackagePlanWriteSerializer, PackagePlanSelfWriteSerializer),
    (AvailabilitySlotSerializer, AvailabilitySlotWriteSerializer, AvailabilitySlotSelfWriteSerializer),
    (AppointmentSerializer, AppointmentWriteSerializer, AppointmentSelfWriteSerializer),
]


def read_only_fields(serializer_class):
    return {name for name, field in serializer_class().fields.items() if field.read_only}


class SerializerRolesTests(SimpleTestCase):
    def test_owner_write_differs_from_admin_write_only_by_professional_being_read_only(self):
        for read, admin_write, owner_write in ROLES:
            with self.subTest(resource=admin_write.__name__):
                admin_fields, owner_fields = admin_write().fields, owner_write().fields
                self.assertEqual(list(admin_fields), list(owner_fields))  # mesmos campos, mesma ordem
                self.assertIn("professional", admin_fields)
                self.assertFalse(admin_fields["professional"].read_only)
                self.assertTrue(owner_fields["professional"].read_only)
                self.assertEqual(read_only_fields(owner_write), read_only_fields(admin_write) | {"professional"})
                for name in admin_fields.keys() - {"professional"}:  # nada mais muda (obrigatoriedade, limites...)
                    self.assertEqual(admin_fields[name].required, owner_fields[name].required, name)

    def test_read_serializers_expose_the_same_fields_and_change_nothing(self):
        for read, admin_write, _ in ROLES:
            with self.subTest(resource=read.__name__):
                self.assertEqual(read_only_fields(read), set(read().fields))
                self.assertTrue(set(read().fields) <= set(admin_write().fields) | {"used_sessions", "remaining_sessions"})
