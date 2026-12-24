import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { loadSettings } from "../lib/settings";
import { StepsStack } from "../lib/steps-stack";

function synth(env: NodeJS.ProcessEnv = {}) {
  const settings = loadSettings(env);
  const stack = new StepsStack(new App(), "Test", { settings });
  return Template.fromStack(stack);
}

describe("StepsStack", () => {
  const template = synth();

  it("bucket de mídia é privado, criptografado e só aceita HTTPS", () => {
    template.hasResourceProperties("AWS::S3::Bucket", {
      BucketName: "vivamente-local-media",
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true,
      },
      BucketEncryption: { ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } }] },
    });
    template.hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: { Statement: Match.arrayWith([Match.objectLike({ Effect: "Deny", Condition: { Bool: { "aws:SecureTransport": "false" } } })]) },
    });
  });

  it("CORS do bucket usa só as origens configuradas, nunca curinga", () => {
    template.hasResourceProperties("AWS::S3::Bucket", {
      CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedOrigins: ["http://localhost:5173", "http://localhost:3000"], AllowedMethods: ["GET", "PUT"] })] },
    });
    const custom = synth({ CORS_ORIGINS: " https://app.vivamente.com.br , https://vivamente.com.br " });
    custom.hasResourceProperties("AWS::S3::Bucket", {
      CorsConfiguration: { CorsRules: [Match.objectLike({ AllowedOrigins: ["https://app.vivamente.com.br", "https://vivamente.com.br"] })] },
    });
  });

  it("cada fila tem fila de mensagens mortas com 5 tentativas", () => {
    for (const name of ["identity-sync", "appointment-reminders"]) {
      template.hasResourceProperties("AWS::SQS::Queue", {
        QueueName: `vivamente-local-${name}`,
        RedrivePolicy: { maxReceiveCount: 5, deadLetterTargetArn: Match.anyValue() },
      });
      template.hasResourceProperties("AWS::SQS::Queue", { QueueName: `vivamente-local-${name}-dlq`, MessageRetentionPeriod: 14 * 24 * 3600 });
    }
    template.resourceCountIs("AWS::SQS::Queue", 4);
  });

  it("o tópico de eventos entrega cru na fila de lembretes", () => {
    template.hasResourceProperties("AWS::SNS::Topic", { TopicName: "vivamente-local-events" });
    template.hasResourceProperties("AWS::SNS::Subscription", { Protocol: "sqs", RawMessageDelivery: true });
  });

  it("segredos são só o cofre com marcador (o valor real nunca está no código) e a config é não secreta", () => {
    for (const name of ["firebase", "resend", "turnstile"]) {
      template.hasResourceProperties("AWS::SecretsManager::Secret", {
        Name: `vivamente/local/${name}`,
        GenerateSecretString: Match.objectLike({ SecretStringTemplate: "{}" }),
      });
    }
    template.hasResourceProperties("AWS::SSM::Parameter", { Name: "/vivamente/local/num-proxies", Value: "0" });
    template.hasResourceProperties("AWS::SSM::Parameter", { Name: "/vivamente/local/refresh-cookie-max-age", Value: "1209600" });
    template.hasResourceProperties("AWS::SSM::Parameter", { Name: "/vivamente/local/platform-public-url", Value: "http://localhost:5173" });
  });

  it("identidade de remetente no SES", () => {
    template.hasResourceProperties("AWS::SES::EmailIdentity", { EmailIdentity: "nao-responda@vivamente.example" });
  });

  it("permite desativar SES sem remover os outros recursos", () => {
    const withoutSes = synth({ STEPS_ENABLE_SES: "false" });
    withoutSes.resourceCountIs("AWS::SES::EmailIdentity", 0);
    withoutSes.resourceCountIs("AWS::S3::Bucket", 1);
    withoutSes.resourceCountIs("AWS::SQS::Queue", 4);
    withoutSes.resourceCountIs("AWS::SNS::Topic", 1);
    withoutSes.resourceCountIs("AWS::SSM::Parameter", 3);
    withoutSes.resourceCountIs("AWS::SecretsManager::Secret", 3);
  });

  it("recusa opção SES inválida para não desativar silenciosamente", () => {
    expect(() => loadSettings({ STEPS_ENABLE_SES: "yes" })).toThrow("STEPS_ENABLE_SES");
    expect(loadSettings({ STEPS_ENABLE_SES: "true" }).enableSes).toBe(true);
  });

  it("o ambiente entra nos nomes: outro stage não colide com o local", () => {
    const prod = synth({ STEPS_STAGE: "prod", NUM_PROXIES: "1" });
    prod.hasResourceProperties("AWS::S3::Bucket", { BucketName: "vivamente-prod-media" });
    prod.hasResourceProperties("AWS::SSM::Parameter", { Name: "/vivamente/prod/num-proxies", Value: "1" });
  });

  it("expõe as saídas que o restante do projeto precisa (aparecem na interface do LocalStack)", () => {
    expect(Object.keys(template.toJSON().Outputs).sort()).toEqual(
      ["AppointmentRemindersQueueUrl", "EventsTopicArn", "IdentitySyncQueueUrl", "MediaBucket"],
    );
  });
});
