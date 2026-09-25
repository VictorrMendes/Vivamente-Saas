from config.mixins import ensure_owned, resolve_own_professional_or_403


def create_clinical_record(user, serializer):
    professional = resolve_own_professional_or_403(user)
    client = serializer.validated_data["client"]
    appointment = serializer.validated_data.get("appointment")
    ensure_owned(professional, client=client, appointment=appointment)
    serializer.save(professional=professional, author=user)


def update_clinical_record(serializer):
    instance = serializer.instance
    client = serializer.validated_data.get("client", instance.client)
    appointment = serializer.validated_data.get("appointment", instance.appointment)
    ensure_owned(instance.professional, client=client, appointment=appointment)
    serializer.save()
