import { Duration } from "aws-cdk-lib";
import * as sns from "aws-cdk-lib/aws-sns";
import * as subscriptions from "aws-cdk-lib/aws-sns-subscriptions";
import * as sqs from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";

export interface MessagingProps {
  prefix: string;
}

const MAX_RECEIVES = 5; // depois de 5 tentativas a mensagem vai para a fila de mensagens mortas

/** Filas com DLQ e o tópico de eventos do domínio (consulta agendada, confirmada, cancelada...). */
export class Messaging extends Construct {
  readonly identitySync: sqs.Queue;
  readonly appointmentReminders: sqs.Queue;
  readonly events: sns.Topic;

  constructor(scope: Construct, id: string, props: MessagingProps) {
    super(scope, id);

    const withDeadLetter = (name: string) => {
      const deadLetter = new sqs.Queue(this, `${name}Dlq`, {
        queueName: `${props.prefix}-${name}-dlq`,
        retentionPeriod: Duration.days(14),
        enforceSSL: true,
      });
      return new sqs.Queue(this, name, {
        queueName: `${props.prefix}-${name}`,
        visibilityTimeout: Duration.seconds(60),
        enforceSSL: true,
        deadLetterQueue: { queue: deadLetter, maxReceiveCount: MAX_RECEIVES },
      });
    };

    // Sincronização Oauth -> Back (hoje é HTTP com outbox; a fila é o destino natural do outbox).
    this.identitySync = withDeadLetter("identity-sync");
    // Lembretes de consulta, alimentados pelo tópico de eventos.
    this.appointmentReminders = withDeadLetter("appointment-reminders");

    this.events = new sns.Topic(this, "Events", { topicName: `${props.prefix}-events`, enforceSSL: true });
    this.events.addSubscription(
      new subscriptions.SqsSubscription(this.appointmentReminders, { rawMessageDelivery: true }),
    );
  }
}
