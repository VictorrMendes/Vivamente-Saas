# steps

Infraestrutura AWS do VivaMente, em código (AWS CDK, TypeScript). Feita para o **LocalStack**: os recursos são criados no seu LocalStack e você os acompanha pela interface web dele. O mesmo código serve para uma AWS real depois.

## O que cria

Uma stack por ambiente (`Steps-<stage>`), com o `stage` no nome de todos os recursos (`vivamente-local-...`):

| Serviço | Recurso | Para quê |
|---|---|---|
| S3 | `vivamente-<stage>-media` | Fotos de perfil e futuros anexos. Privado, criptografado, só HTTPS, CORS só das origens configuradas. |
| SQS | `identity-sync` e `appointment-reminders`, cada uma com fila de mensagens mortas (`-dlq`, 5 tentativas) | Sincronização Oauth → Back e lembretes de consulta. |
| SNS | `vivamente-<stage>-events` | Eventos do domínio; entrega na fila de lembretes. |
| Secrets Manager | `vivamente/<stage>/firebase`, `vivamente/<stage>/resend`, `vivamente/<stage>/turnstile` | Cofres dos segredos. O valor real é colocado à mão (abaixo). |
| SSM | `/vivamente/<stage>/num-proxies`, `refresh-cookie-max-age`, `platform-public-url` | Configuração não secreta do Back e do Oauth. |
| SES (opcional) | Identidade do remetente | E-mail transacional; exige `STEPS_ENABLE_SES=true` e suporte a SESv2 no destino. |

**Ainda não ligado:** Back, Oauth e as duas frentes continuam usando o que já usavam (Resend, foto no banco, `.env`). Este projeto só cria a infraestrutura; trocar cada uso pelo serviço AWS é um passo à parte.

### SES e licença do servidor atual

Em 24/09/2026, `sesv2 list-email-identities` no servidor respondeu que SESv2
não está incluído na licença ativa. Por isso `.env.example` usa
`STEPS_ENABLE_SES=false`: a identidade SES fica fora desta stack e os demais
recursos continuam definidos. As aplicações permanecem usando Resend.
O health check pode listar `sesv2` como `available` mesmo sem autorização de uso.

Para habilitar a identidade depois, use `STEPS_ENABLE_SES=true` no `.env` de um
ambiente com suporte ao serviço. Sem a variável, o código mantém SES habilitado.
Os comandos `bootstrap`/`deploy` carregam `.env`; `npm run synth` isolado usa
somente as variáveis do processo. Para validar a configuração local exata:

```powershell
node --env-file=.env node_modules/aws-cdk-local/bin/cdklocal synth --quiet
```

Se a primeira tentativa terminou em `ROLLBACK_COMPLETE`, remova apenas a stack
falhada `Steps-local` antes de repetir o deploy (a confirmação será interativa).
Não remova `CDKToolkit`, pois o bootstrap já concluiu:

```powershell
node --env-file=.env node_modules/aws-cdk-local/bin/cdklocal destroy Steps-local
npm run deploy
```

Esses comandos modificam o LocalStack e são executados pelo usuário. Não use a
remoção como procedimento genérico de atualização de uma stack com dados.

## Como usar

Precisa de Node 22 ou superior e de um LocalStack acessível.

```
cd steps
npm install
cp .env.example .env      # ajuste AWS_ENDPOINT_URL para o endereço do seu LocalStack
npm run bootstrap         # uma vez por LocalStack
npm run deploy            # cria ou atualiza tudo
```

Outros comandos:

- `npm test`: testes da stack (não precisam de LocalStack).
- `npm run typecheck`: checagem de tipos.
- `npm run synth`: gera o CloudFormation sem publicar (não precisa de LocalStack).
- `npm run destroy`: apaga tudo que a stack criou.

O `.env` já é ignorado pelo Git. Use sempre credenciais de mentira (`test`) contra o LocalStack: **nunca coloque credenciais reais da AWS neste projeto**.

## Interface web do LocalStack

### Acesso ao servidor caseiro por túnel SSH (Windows/PowerShell)

Em um terminal separado, mantenha o encaminhamento aberto. Se já houver um túnel
na porta 4566, reutilize-o:

```powershell
ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -L 127.0.0.1:4566:localhost:4566 vmserver@100.76.13.94
```

O `steps/.env` deve definir os dois endpoints exigidos pelo `cdklocal`:

```dotenv
AWS_ENDPOINT_URL=http://127.0.0.1:4566
AWS_ENDPOINT_URL_S3=http://s3.localhost.localstack.cloud:4566
```

O hostname do S3 e seus subdomínios resolvem para `127.0.0.1`, usando o mesmo túnel.
Não substitua o endpoint S3 pelo IP: o hostname permite identificar as chamadas
S3 e acessar os buckets por subdomínio. Use credenciais fictícias `test`.
O endereço do painel web não é o endpoint das APIs AWS.
O túnel fica acessível somente neste computador; uma aplicação em container
precisará de um endereço de rede próprio para chegar ao LocalStack.

Para conferir a conexão sem criar recursos:

```powershell
Invoke-RestMethod http://127.0.0.1:4566/_localstack/health
```

O painel está em [Resource Browser](https://app.localstack.cloud/inst/default/resources).
Confira se a instância selecionada aponta para o endpoint encaminhado.

Depois do `deploy`, abra o painel do LocalStack, em Resource Browser ou CloudFormation, e procure a stack `Steps-local`. As saídas (`MediaBucket`, filas, tópico) aparecem na aba de saídas. Ali você navega pelo bucket, pelas filas, pelos segredos e pelos parâmetros.

## Colocar os segredos

O deploy cria os cofres com um marcador. Coloque o valor real por fora do repositório:

```
awslocal secretsmanager put-secret-value --secret-id vivamente/local/firebase --secret-string file://firebase-service-account.json
awslocal secretsmanager put-secret-value --secret-id vivamente/local/resend --secret-string '{"api_key":"..."}'
awslocal secretsmanager put-secret-value --secret-id vivamente/local/turnstile --secret-string '{"site_key":"...","secret_key":"..."}'
```

Um novo `deploy` **não** sobrescreve o valor colocado.

## Ambientes

`STEPS_STAGE` escolhe o ambiente (`local`, `dev`, `prod`). Cada um tem recursos com nome próprio. Para uma AWS real, ajuste antes:
- o bucket está com `RemovalPolicy.DESTROY` (`lib/storage.ts`); troque por `RETAIN`;
- nomes de bucket são únicos no mundo inteiro; talvez precise de um sufixo;
- o SES real exige confirmar o e-mail do remetente e pedir saída do modo sandbox.

## Estrutura

```
bin/steps.ts          entrada do CDK
lib/settings.ts       lê o ambiente (.env) e devolve as configurações
lib/steps-stack.ts    a stack: junta os quatro blocos abaixo
lib/storage.ts        S3
lib/messaging.ts      SQS e SNS
lib/parameters.ts     Secrets Manager e SSM
lib/email.ts          SES
test/                 testes da stack
```
