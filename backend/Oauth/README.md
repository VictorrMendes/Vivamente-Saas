# VivaMente — identidade

Execute os comandos nesta pasta, com o ambiente Python e as variáveis do
`.env.example` configurados. Nunca use o banco de produção para testes.

## Primeiro administrador

```powershell
python manage.py migrate
python manage.py create_admin seu-email@exemplo.com
```

O comando solicita a senha sem exibi-la, cria a conta pelo Firebase e enfileira
a sincronização para o Back. Não passe senhas pela linha de comando.
Verifique a conectividade e a sincronização antes de acessar a plataforma:

```powershell
python manage.py sync_identity_outbox
```

Em operação, esse reprocessamento precisa de execução periódica e acompanhamento
de eventos que falharam. O comando não cria um worker permanente.

## Login em duas etapas (desligado)

**Desligado por enquanto.** Sem `LOGIN_SECOND_FACTOR=true`, `POST /oauth/v1/login` confere a senha e já devolve
`{idToken, expiresIn, user}` com o cookie de refresh; nenhum e-mail é enviado. Para religar, use a mesma variável
no Oauth **e** no Back (só no Back, ele recusaria todo mundo). Ligado, funciona assim:

1. `POST /oauth/v1/login` `{email, password}` confere a senha, envia um código de 6 dígitos ao e-mail
   da conta (Resend) e devolve `{challengeId, expiresIn}`. Ainda não há token nem cookie.
2. `POST /oauth/v1/login/verify` `{challengeId, code}` devolve `{idToken, expiresIn, user}` e o cookie
   de refresh. A sessão nasce de um custom token com a marca `vm_2fa` (ADR 0003).

O código vale 10 minutos, aceita 5 tentativas e é de uso único; pedir outro (repetindo o login) anula o
anterior. Limites: 5 códigos por conta a cada 10 minutos e 10 tentativas por minuto por IP. A conta do
serviço do Firebase precisa poder assinar custom tokens (chave em `FIREBASE_CREDENTIALS_PATH`), e, com a
segunda etapa ligada, sem o Resend ninguém entra.

### Captcha em acesso estranho

`POST /oauth/v1/login` e `POST /oauth/v1/password/forgot` pedem o Cloudflare Turnstile só quando o acesso é
estranho: a conta nunca entrou deste IP, ou houve 3 falhas (senha ou código) em 15 minutos no e-mail ou no IP.
Sem um token aceito a resposta é `403` com `captchaSiteKey`; o cliente mostra o widget e repete o pedido com
`captchaToken`. Reenviar o código dentro dos 10 minutos de validade não pede outro. O `forgot` de um `ADMIN`
autenticado não recebe captcha (envio do link de acesso pelas telas Usuários e Institucional).

`TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET_KEY`: em desenvolvimento, vazias usam as chaves de teste da
Cloudflare; em produção são obrigatórias. Com a Cloudflare fora do ar, o acesso estranho recebe `502`. O IP
vem de `NUM_PROXIES`: atrás de um load balancer, configure `1`, senão todos parecem o mesmo cliente.

### Sessão

Com a segunda etapa ligada, o Oauth e o Back recusam com `401` qualquer ID token sem `vm_2fa: true`, inclusive
os emitidos antes desta regra: quem estava logado entra de novo uma vez.

### Conferência do token

Back e Oauth conferem o ID token localmente, sem consultar o Firebase a cada requisição (ADR 0006). Conta
desativada é barrada pelo cadastro local. Revogação e "sair de todos os aparelhos" valem na próxima renovação da
sessão: um token já emitido vale até expirar (no máximo 1 h).

## Administração de contas

Feita pela tela **Usuários** da Plataforma, só para `ADMIN` (ADR 0002); o Oauth
não tem `/admin`. Ninguém desativa, rebaixa ou exclui a própria conta, e quem
altera a de outra pessoa precisa ser administrador ativo: a API responde 403, e
sempre sobra ao menos um administrador.

## Desenvolvimento e testes

`POST /oauth/v1/logout` limpa o cookie de refresh deste navegador mesmo com
Bearer expirado, inválido ou ausente. O cliente deve enviar `credentials: include`
para aceitar a remoção do cookie. `allDevices: true` continua exigindo identidade
válida: sem ela, retorna 401; falha de revogação no Firebase retorna 502. Essas
respostas também removem o cookie local, sem declarar a revogação global concluída.
Os demais endpoints mantêm a autenticação obrigatória.

```powershell
python manage.py runserver
python manage.py test apps tests
```

O runserver usa a porta 8003; o Compose expõe 8001. Configure a plataforma
com a porta escolhida. Para testes, defina DATABASE_URL apontando explicitamente
para PostgreSQL local e separado dos bancos de trabalho.
