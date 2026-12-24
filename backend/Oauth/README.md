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
