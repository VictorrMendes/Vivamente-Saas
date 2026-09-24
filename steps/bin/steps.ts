import { App } from "aws-cdk-lib";
import { loadSettings } from "../lib/settings";
import { StepsStack } from "../lib/steps-stack";

const settings = loadSettings();
const app = new App();

new StepsStack(app, `Steps-${settings.stage}`, {
  settings,
  // 000000000000 é a conta padrão do LocalStack; numa AWS real, o CDK usa as credenciais ativas.
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT ?? "000000000000",
    region: process.env.CDK_DEFAULT_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1",
  },
});
