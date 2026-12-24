import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import close_old_connections

from apps.auth import back_sync, identity_queue


class Command(BaseCommand):
    help = "Publica eventos pendentes e consome a fila SQS de identidade; requer IDENTITY_SYNC_TRANSPORT=sqs."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Executa um ciclo sem long polling.")

    def handle(self, *args, **options):
        if settings.IDENTITY_SYNC_TRANSPORT != "sqs":
            raise CommandError("Ative IDENTITY_SYNC_TRANSPORT=sqs antes de iniciar este consumidor.")
        try:
            client = identity_queue.get_client()
            url = identity_queue.queue_url(client)
        except Exception as exc:
            raise CommandError(f"Não foi possível abrir a fila: {type(exc).__name__}. Confira SDK, endpoint e credenciais.") from None
        try:
            while True:
                close_old_connections()
                try:
                    published = back_sync.process_pending(limit=10)
                    acknowledged = identity_queue.consume_once(client, url, wait_seconds=0 if options["once"] else 20)
                    if options["once"]:
                        self.stdout.write(f"{published} evento(s) publicado(s), {acknowledged} mensagem(ns) confirmada(s).")
                        return
                except Exception as exc:
                    if options["once"]:
                        raise CommandError(f"Ciclo falhou: {type(exc).__name__}.") from None
                    self.stderr.write(f"Falha transitória no consumidor: {type(exc).__name__}.")
                    time.sleep(5)
        except KeyboardInterrupt:
            self.stdout.write("Consumidor encerrado; mensagens sem confirmação voltam à fila.")
