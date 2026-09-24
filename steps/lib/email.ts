import * as ses from "aws-cdk-lib/aws-ses";
import { Construct } from "constructs";

export interface EmailProps {
  senderEmail: string;
}

/** Identidade de remetente no SES. No LocalStack a verificação é automática; na AWS real chega um e-mail de confirmação. */
export class Email extends Construct {
  readonly sender: ses.EmailIdentity;

  constructor(scope: Construct, id: string, props: EmailProps) {
    super(scope, id);
    this.sender = new ses.EmailIdentity(this, "Sender", { identity: ses.Identity.email(props.senderEmail) });
  }
}
