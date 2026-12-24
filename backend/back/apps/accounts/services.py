from rest_framework import exceptions

from apps.audit.services import log_action

from .models import User


class VersionConflict(exceptions.APIException):
    status_code = 409
    default_detail = "Evento de identidade desatualizado (version <= aplicada)."
    default_code = "conflict"


def _lock_user(firebase_uid):
    return User.objects.select_for_update().filter(firebase_uid=firebase_uid).first()


def apply_identity_put(firebase_uid, data, request_id):
    """Cria ou atualiza o User pelo firebase_uid, na ordem de version. Roda dentro de transaction.atomic().
    Devolve (user, status): 201 criado, 200 alterado, 204 só avançou a version."""
    user = _lock_user(firebase_uid)
    if user is None:
        user = User.objects.create(
            firebase_uid=firebase_uid,
            email=data["email"],
            role=data["role"],
            active=data["active"],
            identity_version=data["version"],
        )
        status_code = 201
    elif data["version"] <= user.identity_version:
        raise VersionConflict()
    else:
        changed = (
            user.email != data["email"]
            or user.role != data["role"]
            or user.active != data["active"]
        )
        user.identity_version = data["version"]
        if changed:
            user.email = data["email"]
            user.role = data["role"]
            user.active = data["active"]
            user.save(update_fields=["email", "role", "active", "identity_version"])
            status_code = 200
        else:
            user.save(update_fields=["identity_version"])
            status_code = 204

    log_action(
        user,
        "identity_sync_put",
        "user",
        user.id,
        metadata={
            "role": data["role"],
            "active": data["active"],
            "version": data["version"],
            "request_id": request_id,
        },
    )
    return user, status_code


def apply_identity_delete(firebase_uid, data, request_id):
    """Desativa o User (nunca apaga), na ordem de version. Roda dentro de transaction.atomic().
    Devolve (user, status): 200 desativado, 204 já inativo ou desconhecido."""
    user = _lock_user(firebase_uid)
    if user is None:
        # Tombstone: nunca existiu localmente, mas registramos a
        # version mesmo assim - sem isso, um PUT atrasado (fora
        # de ordem) com version menor chegaria depois e
        # ressuscitaria um usuario que o Oauth ja deletou.
        user = User.objects.create(
            firebase_uid=firebase_uid,
            email="",
            role=User.THERAPIST,
            active=False,
            identity_version=data["version"],
        )
        status_code = 204
    elif data["version"] <= user.identity_version:
        raise VersionConflict()
    elif not user.active:
        user.identity_version = data["version"]
        user.save(update_fields=["identity_version"])
        status_code = 204
    else:
        user.active = False
        user.identity_version = data["version"]
        user.save(update_fields=["active", "identity_version"])
        status_code = 200

    log_action(
        user,
        "identity_sync_delete",
        "user",
        user.id,
        metadata={"version": data["version"], "request_id": request_id},
    )
    return user, status_code
