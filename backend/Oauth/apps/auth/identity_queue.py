"""SQS schedules delivery; the authoritative identity payload stays in the Oauth outbox.

The worker invokes the existing signed HTTP contract, keeping Back authentication,
idempotency and version checks. Queue messages never carry contact data or tokens.
"""
import json
import logging
from uuid import UUID

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction

from .models import IdentitySyncOutbox

logger = logging.getLogger("identity_sync")


def get_client():
    if not settings.IDENTITY_SQS_ENDPOINT_URL:
        raise ImproperlyConfigured("Defina AWS_ENDPOINT_URL para o LocalStack; nenhum endpoint AWS é usado implicitamente.")
    # Optional while HTTP transport is active; install requirements before enabling SQS.
    import boto3
    from botocore.config import Config

    return boto3.client("sqs", endpoint_url=settings.IDENTITY_SQS_ENDPOINT_URL,
        region_name=settings.IDENTITY_SQS_REGION,
        config=Config(connect_timeout=3, read_timeout=25, retries={"total_max_attempts": 2}))


def queue_url(client):
    return client.get_queue_url(QueueName=settings.IDENTITY_SYNC_QUEUE_NAME)["QueueUrl"]


def publish(row):
    from .back_sync import _mark_retry

    try:
        client = get_client()
        client.send_message(QueueUrl=queue_url(client), MessageBody=json.dumps({
            "type": "identity.sync", "schema_version": 1, "event_id": row.idempotency_key,
        }))
    except Exception as exc:
        with transaction.atomic():
            current = IdentitySyncOutbox.objects.select_for_update().get(pk=row.pk)
            if current.status == IdentitySyncOutbox.PENDING:
                _mark_retry(current, reason=f"sqs_{type(exc).__name__}")
        logger.warning("identity_queue_publish_failed event_id=%s error_type=%s", row.idempotency_key, type(exc).__name__)
        return False
    # A fast consumer may already have delivered it. Never overwrite SENT/FAILED.
    IdentitySyncOutbox.objects.filter(pk=row.pk, status=IdentitySyncOutbox.PENDING).update(
        status=IdentitySyncOutbox.QUEUED, last_error="")
    row.refresh_from_db()
    return True


def deliver(body):
    """Return True only when it is safe to acknowledge. A transaction commits before ACK."""
    from .back_sync import _send_http

    if not isinstance(body, str) or len(body) > 2048:
        return False
    try:
        event = json.loads(body)
        if not isinstance(event, dict) or set(event) != {"type", "schema_version", "event_id"}:
            return False
        if event["type"] != "identity.sync" or type(event["schema_version"]) is not int or event["schema_version"] != 1:
            return False
        event_id = str(UUID(event["event_id"]))
    except (ValueError, TypeError, AttributeError):
        return False

    with transaction.atomic():
        row = IdentitySyncOutbox.objects.select_for_update().filter(idempotency_key=event_id).first()
        if row is None:
            return False
        if row.status == IdentitySyncOutbox.SENT:
            return True
        if row.status == IdentitySyncOutbox.FAILED:
            return False  # Keep the message for the configured DLQ; don't lose rejected events.
        # Standard queues can reorder events. The Back also rejects obsolete versions.
        earlier = IdentitySyncOutbox.objects.filter(firebase_uid=row.firebase_uid, version__lt=row.version,
            status__in=[IdentitySyncOutbox.PENDING, IdentitySyncOutbox.QUEUED]).exists()
        if earlier:
            return False
        return _send_http(row)


def consume_once(client, url, wait_seconds=20):
    response = client.receive_message(QueueUrl=url, MaxNumberOfMessages=1,
        WaitTimeSeconds=wait_seconds, VisibilityTimeout=60)
    acknowledged = 0
    for message in response.get("Messages", []):
        try:
            if deliver(message.get("Body")):
                client.delete_message(QueueUrl=url, ReceiptHandle=message["ReceiptHandle"])
                acknowledged += 1
            else:
                logger.warning("identity_queue_delivery_deferred")
        except Exception as exc:
            # A failed ACK is safe: the same idempotency key is used on redelivery.
            logger.warning("identity_queue_consume_failed error_type=%s", type(exc).__name__)
    return acknowledged
