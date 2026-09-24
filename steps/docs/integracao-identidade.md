# Primeira integração: identidade via SQS

## Estado da entrega

Em 24/09/2026, `DescribeStacks` confirmou `Steps-local` em `CREATE_COMPLETE`
na conta local, região `us-east-1`, acessada pelo túnel na porta 4566.
A integração abaixo está implementada e mantém `IDENTITY_SYNC_TRANSPORT=http`
por padrão. Nenhum `.env` ativo do Oauth foi alterado e nenhum consumidor foi
iniciado contra os dados atuais.

O SDK boto3 foi declarado em `backend/Oauth/requirements.txt`. Sua instalação
local foi recusada nesta sessão. Os testes de lógica usam banco de teste e
clientes SQS/HTTP simulados; o fluxo completo com SQS e Back reais ainda precisa
ser validado depois da instalação. Não confundir a confirmação da stack com a
validação funcional desta integração.

## Fluxo

1. A alteração do usuário e o evento são gravados juntos no PostgreSQL do Oauth.
2. Depois do commit, o publicador envia uma referência para a fila
   `vivamente-local-identity-sync`: tipo, versão do formato e UUID do evento.
   E-mail, papel, dados de contato, tokens e prontuários não entram na mensagem.
3. O status `QUEUED` significa publicação na fila, não sincronização concluída.
4. `consume_identity_queue` roda como processo separado do Oauth. Ele busca o
   conteúdo original no banco, gera um JWT de serviço novo e usa a API interna
   existente do Back. A API continua validando assinatura, escopo, versão e
   chave de idempotência.
5. Só após sucesso e commit o consumidor remove a mensagem. Uma nova entrega
   de um evento `SENT` apenas confirma a mensagem, sem repetir a operação HTTP.
6. Indisponibilidade não confirma a mensagem. Erros permanentes ou tentativas
   esgotadas ficam `FAILED` no banco, com a mensagem destinada à DLQ conforme
   a política da fila. Mensagens desconhecidas ou malformadas também não são
   executadas. Eventos posteriores aguardam versões anteriores pendentes.

## Habilitar no ambiente local

Com o terminal na pasta `backend/Oauth` e o ambiente virtual dessa aplicação
ativado, execute manualmente:

```powershell
python -m pip install -r requirements.txt
python manage.py migrate
```

Edite o `.env` do **Oauth**, não o `.env` de `steps`, com:

```dotenv
IDENTITY_SYNC_TRANSPORT=sqs
IDENTITY_SYNC_QUEUE_NAME=vivamente-local-identity-sync
AWS_ENDPOINT_URL=http://127.0.0.1:4566
AWS_DEFAULT_REGION=us-east-1
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
AWS_EC2_METADATA_DISABLED=true
```

Preserve `BACK_INTERNAL_URL` e o par de chaves de serviço já configurado. O Back
precisa estar acessível nesse endereço. Reinicie o Oauth após editar o `.env`.
Mantenha o túnel SSH aberto e inicie o consumidor em outro terminal:

```powershell
python manage.py consume_identity_queue
```

O processo também republica eventos `PENDING` usando o retry existente. Para
executar somente um ciclo (pode publicar eventos pendentes reais):

```powershell
python manage.py consume_identity_queue --once
```

No servidor, o worker usa a mesma imagem, configuração e banco do Oauth; somente
o comando muda. `127.0.0.1` dentro de um container aponta para o próprio container:
configure o hostname do LocalStack acessível na rede Docker antes de subir ali.

## Validação funcional pendente

Em ambiente de teste com dados fictícios: alterar uma identidade, observar
`PENDING → QUEUED → SENT` e conferir a versão no Back. Repetir a mensagem deve
preservar o resultado. Interromper o Back deve conservar a mensagem; após
restaurá-lo, a entrega deve concluir. Testar a DLQ com evento inválido isolado.
Não enviar mensagens artificiais para a fila usada por um consumidor com dados reais.

## Operação e limites

- Monitorar quantidade/idade de `PENDING`, `QUEUED`, `FAILED`, saúde do processo
  e quantidade de mensagens na DLQ. O worker não emite payloads em logs.
- A persistência do evento fica no PostgreSQL. Se o LocalStack perder a fila,
  eventos `QUEUED` não são republicados automaticamente nesta etapa: a recuperação
  controlada do outbox e da DLQ ainda precisa de um comando administrativo.
- Não trocar de `sqs` para `http` com eventos `QUEUED` sem antes drená-los ou
  planejar sua recuperação. O retry HTTP normal só lê `PENDING`.
- Não há envio de WhatsApp, lembretes ou consumo de SNS nesta entrega. A fila
  `appointment-reminders` terá contrato, agendamento e consumidor próprios.
