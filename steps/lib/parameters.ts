import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";
import type { Settings } from "./settings";

export interface ParametersProps {
  stage: string;
  parameters: Settings["parameters"];
}

// Segredos que hoje ficam em .env (Firebase, Resend, Turnstile). O CDK só cria o cofre; o VALOR real é
// colocado depois, à mão, e nunca entra no repositório:
//   awslocal secretsmanager put-secret-value --secret-id vivamente/local/firebase --secret-string file://firebase.json
// generateSecretString só age na criação: um novo `deploy` não sobrescreve o valor já colocado.
const SECRETS = ["firebase", "resend", "turnstile"] as const;

/** Segredos (Secrets Manager) e configuração não secreta (SSM Parameter Store). */
export class Parameters extends Construct {
  readonly secrets: Record<(typeof SECRETS)[number], secretsmanager.Secret>;

  constructor(scope: Construct, id: string, props: ParametersProps) {
    super(scope, id);

    this.secrets = Object.fromEntries(
      SECRETS.map((name) => [
        name,
        new secretsmanager.Secret(this, `${name}Secret`, {
          secretName: `vivamente/${props.stage}/${name}`,
          description: `Preencher com put-secret-value (${name}). O valor inicial é só um marcador.`,
          generateSecretString: { secretStringTemplate: "{}", generateStringKey: "placeholder" },
        }),
      ]),
    ) as Parameters["secrets"];

    const values: Record<string, string> = {
      "num-proxies": props.parameters.numProxies,
      "refresh-cookie-max-age": props.parameters.refreshCookieMaxAge,
      "platform-public-url": props.parameters.platformPublicUrl,
    };
    for (const [key, value] of Object.entries(values)) {
      new ssm.StringParameter(this, `Param-${key}`, {
        parameterName: `/vivamente/${props.stage}/${key}`,
        stringValue: value,
      });
    }
  }
}
