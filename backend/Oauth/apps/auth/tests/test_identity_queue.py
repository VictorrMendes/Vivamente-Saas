import json
import uuid
from io import StringIO
from unittest.mock import Mock, patch

import requests
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from apps.auth import back_sync, identity_queue
from apps.auth.models import IdentitySyncOutbox, OauthUser


@override_settings(IDENTITY_SYNC_TRANSPORT="sqs", BACK_INTERNAL_URL="http://back.test")
class IdentityQueueTests(TestCase):
    def setUp(self):
        self.user = OauthUser.objects.create(firebase_uid="queue-test", email="queue@example.com", role="THERAPIST")
        self.sqs = Mock()
        self.sqs.get_queue_url.return_value = {"QueueUrl": "http://localstack.test/queue"}
        self.sqs.receive_message.return_value = {}
        client = patch("apps.auth.identity_queue.get_client", return_value=self.sqs)
        client.start()
        self.addCleanup(client.stop)
        token = patch("apps.auth.back_sync._service_jwt", return_value="test-service-token")
        token.start()
        self.addCleanup(token.stop)

    def enqueue(self):
        with self.captureOnCommitCallbacks(execute=True):
            row = back_sync.enqueue_identity_event(self.user, IdentitySyncOutbox.PUT)
        row.refresh_from_db()
        return row

    def body(self, row):
        return json.dumps({"type": "identity.sync", "schema_version": 1, "event_id": row.idempotency_key})

    def receive(self, row):
        self.sqs.receive_message.return_value = {"Messages": [{"Body": self.body(row), "ReceiptHandle": "receipt"}]}
        return identity_queue.consume_once(self.sqs, "http://localstack.test/queue", wait_seconds=0)

    @patch("apps.auth.back_sync.requests.put")
    def test_publish_only_after_commit_without_identity_data_in_message(self, put):
        with self.captureOnCommitCallbacks(execute=False) as callbacks:
            row = back_sync.enqueue_identity_event(self.user, IdentitySyncOutbox.PUT)
            self.sqs.send_message.assert_not_called()
        callbacks[0]()
        row.refresh_from_db()
        self.assertEqual(row.status, IdentitySyncOutbox.QUEUED)
        self.assertIsNone(row.processed_at)
        self.assertEqual(json.loads(self.sqs.send_message.call_args.kwargs["MessageBody"]),
                         json.loads(self.body(row)))
        put.assert_not_called()

    @patch("apps.auth.back_sync.requests.put", return_value=Mock(status_code=201))
    def test_consumer_delivers_and_acknowledges_duplicate_without_second_http_request(self, put):
        row = self.enqueue()
        self.assertEqual(self.receive(row), 1)
        row.refresh_from_db()
        self.assertEqual(row.status, IdentitySyncOutbox.SENT)
        self.assertEqual(self.receive(row), 1)
        put.assert_called_once()
        self.assertEqual(put.call_args.kwargs["headers"]["Idempotency-Key"], row.idempotency_key)
        self.assertEqual(self.sqs.delete_message.call_count, 2)

    @patch("apps.auth.back_sync.requests.put", return_value=Mock(status_code=503))
    def test_temporary_delivery_failure_keeps_message_and_outbox_for_retry(self, put):
        row = self.enqueue()
        self.assertEqual(self.receive(row), 0)
        self.sqs.delete_message.assert_not_called()
        row.refresh_from_db()
        self.assertEqual((row.status, row.attempts), (IdentitySyncOutbox.QUEUED, 1))

    @patch("apps.auth.back_sync.requests.put", side_effect=requests.exceptions.Timeout("test"))
    def test_exhausted_http_retries_keep_message_for_dlq(self, put):
        row = self.enqueue()
        for _ in range(back_sync.MAX_ATTEMPTS + 1):
            self.assertEqual(self.receive(row), 0)
        row.refresh_from_db()
        self.assertEqual(row.status, IdentitySyncOutbox.FAILED)
        self.assertEqual(put.call_count, back_sync.MAX_ATTEMPTS)
        self.sqs.delete_message.assert_not_called()

    def test_publish_failure_leaves_event_pending(self):
        self.sqs.send_message.side_effect = RuntimeError("test failure")
        row = self.enqueue()
        self.assertEqual((row.status, row.attempts), (IdentitySyncOutbox.PENDING, 1))
        self.assertEqual(row.last_error, "sqs_RuntimeError")

    def test_ambiguous_publish_error_does_not_overwrite_fast_consumer_success(self):
        def sent_before_response(**kwargs):
            event = json.loads(kwargs["MessageBody"])
            IdentitySyncOutbox.objects.filter(idempotency_key=event["event_id"]).update(status=IdentitySyncOutbox.SENT)
            raise RuntimeError("lost publication response")
        self.sqs.send_message.side_effect = sent_before_response
        row = self.enqueue()
        self.assertEqual(row.status, IdentitySyncOutbox.SENT)
        self.assertEqual(row.attempts, 0)

    @patch("apps.auth.back_sync.requests.put", return_value=Mock(status_code=200))
    def test_later_event_waits_for_earlier_version(self, put):
        first = self.enqueue()
        second = self.enqueue()
        self.assertFalse(identity_queue.deliver(self.body(second)))
        put.assert_not_called()
        self.assertTrue(identity_queue.deliver(self.body(first)))
        self.assertTrue(identity_queue.deliver(self.body(second)))
        self.assertEqual(put.call_count, 2)

    @patch("apps.auth.back_sync.requests.put")
    def test_malformed_unknown_and_payload_injection_are_not_delivered(self, put):
        row = self.enqueue()
        messages = [None, "x" * 2049, "not-json", "[]", "{}", self.body(row).replace(row.idempotency_key, str(uuid.uuid4())),
                    json.dumps({**json.loads(self.body(row)), "payload": {"role": "ADMIN"}})]
        for body in messages:
            with self.subTest(body_type=type(body).__name__):
                self.assertFalse(identity_queue.deliver(body))
        put.assert_not_called()

    @patch("apps.auth.back_sync.requests.put", return_value=Mock(status_code=200))
    def test_ack_failure_retries_without_reapplying_identity(self, put):
        row = self.enqueue()
        self.sqs.delete_message.side_effect = [RuntimeError("connection lost"), None]
        self.assertEqual(self.receive(row), 0)
        self.assertEqual(self.receive(row), 1)
        put.assert_called_once()

    @patch("apps.auth.management.commands.consume_identity_queue.close_old_connections")
    def test_command_once_and_http_guard(self, close_connections):
        call_command("consume_identity_queue", once=True, stdout=StringIO())
        self.assertEqual(self.sqs.receive_message.call_args.kwargs["WaitTimeSeconds"], 0)
        with override_settings(IDENTITY_SYNC_TRANSPORT="http"), self.assertRaises(CommandError):
            call_command("consume_identity_queue", once=True)
