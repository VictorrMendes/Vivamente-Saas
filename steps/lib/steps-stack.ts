import { CfnOutput, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Construct } from "constructs";
import { Email } from "./email";
import { Messaging } from "./messaging";
import { Parameters } from "./parameters";
import type { Settings } from "./settings";
import { Storage } from "./storage";

export interface StepsStackProps extends StackProps {
  settings: Settings;
}

/** Todos os recursos AWS do VivaMente para um ambiente (`stage`). */
export class StepsStack extends Stack {
  constructor(scope: Construct, id: string, props: StepsStackProps) {
    super(scope, id, props);
    const { stage, senderEmail, allowedOrigins, parameters } = props.settings;
    const prefix = `vivamente-${stage}`;

    const storage = new Storage(this, "Storage", { prefix, allowedOrigins });
    const messaging = new Messaging(this, "Messaging", { prefix });
    new Parameters(this, "Parameters", { stage, parameters });
    if (props.settings.enableSes) {
      new Email(this, "Email", { senderEmail });
    }

    Tags.of(this).add("project", "vivamente");
    Tags.of(this).add("stage", stage);

    // Aparecem no fim do `deploy` e na aba de saídas da stack (interface web do LocalStack).
    new CfnOutput(this, "MediaBucket", { value: storage.media.bucketName });
    new CfnOutput(this, "IdentitySyncQueueUrl", { value: messaging.identitySync.queueUrl });
    new CfnOutput(this, "AppointmentRemindersQueueUrl", { value: messaging.appointmentReminders.queueUrl });
    new CfnOutput(this, "EventsTopicArn", { value: messaging.events.topicArn });
  }
}
