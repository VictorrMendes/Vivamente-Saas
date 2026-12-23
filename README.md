<div align="center">

# 🧠 Psique — Gestão para Clínicas de Psicologia

> Plataforma web para psicólogos organizarem pacientes, agenda, prontuários e finanças em um só lugar.

![Status](https://img.shields.io/badge/Status-Em_Desenvolvimento-1D9E75?style=flat-square)
![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwind-css&logoColor=white)
![Django](https://img.shields.io/badge/Django-5-092E20?style=flat-square&logo=django)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker&logoColor=white)

</div>

---

## 💡 Sobre o projeto

# Psique

Psicólogos controlam pacientes, horários e pagamentos em planilhas e mensagens soltas, e isso dificulta saber quem está com sessões vencidas, o que já foi pago e o que foi tratado em cada atendimento. O Psique reúne tudo isso em um só sistema.

## O que faz

- **Pacientes:** cadastro completo com anamnese e histórico.
- **Agenda:** consultas com status e modalidade (presencial ou online).
- **Prontuários:** evolução clínica por sessão, com acesso restrito.
- **Pacotes de sessões:** sessões pré-pagas com controle de uso e validade.
- **Faturamento:** pagamentos, recibos automáticos e balanço mensal.
- **Dashboard:** visão consolidada com alertas clínicos e indicadores.

## Front-end

- **Interface:** Next.js 15 (App Router) com React 19, TypeScript e Tailwind, organizada por domínio: pacientes, agenda, prontuários, pacotes e faturamento.
- **Camadas:** componentes de tela separados de uma camada de serviços que concentra o acesso à API e a agregação dos dados do dashboard.
- **Sessão:** o navegador nunca fala direto com o back-end: route handlers do Next.js fazem o proxy, guardam os tokens em cookies httpOnly e renovam o acesso sozinhos.

## Back-end

- **API:** REST em Django 5 e Django REST Framework, com autenticação JWT (access e refresh) e todas as rotas protegidas por padrão.
- **Isolamento de dados:** cada psicólogo enxerga só os próprios pacientes, consultas, prontuários e pagamentos. O filtro vive em uma ViewSet base, então nenhuma tela nova nasce sem ele.
- **Validação:** regras nos serializers, como impedir uma consulta ligada a paciente de outro psicólogo, e valores monetários em decimal, nunca em ponto flutuante.
- **Regras de negócio no servidor:** agendar uma sessão avulsa ou vender um pacote gera a cobrança correspondente dentro de uma transação, e o saldo de sessões do pacote é calculado pela API.
- **Banco:** modelos com data de criação e alteração, índices pelas consultas mais usadas (psicólogo e data) e PostgreSQL em produção.

## Arquitetura e qualidade

- **Organização:** modelos, serializers, views e rotas separados por responsabilidade.
- **Testes:** 40 testes automatizados no back-end, entre unitários e de integração, e Jest com Testing Library no front.
- **Entrega:** Docker Compose com PostgreSQL, Django com Gunicorn e Next.js em modo standalone.

---

## 📌 Funcionalidades principais

| Funcionalidade             | Descrição                                                          |
| -------------------------- | ------------------------------------------------------------------ |
| 👥 **Pacientes**           | Cadastro completo com anamnese e histórico                         |
| 📅 **Agenda**              | Consultas com status e modalidade (presencial ou online)           |
| 📝 **Prontuários**         | Evolução clínica por sessão, com acesso restrito                   |
| 📦 **Pacotes de sessões**  | Sessões pré-pagas com controle de uso e validade                   |
| 💳 **Faturamento**         | Pagamentos, recibos automáticos e balanço mensal                   |
| 📊 **Dashboard**           | Visão consolidada com alertas e indicadores                        |
| 🔐 **Autenticação segura** | JWT em cookies httpOnly, invisíveis para o JavaScript do navegador |

---

## 🚀 Stack tecnológica

### Frontend

- **[Next.js 15](https://nextjs.org/)** — App Router
- **[React 19](https://react.dev/)** e **[TypeScript](https://www.typescriptlang.org/)**
- **[Tailwind CSS](https://tailwindcss.com/)** — Estilização

### Backend

- **[Django 5](https://www.djangoproject.com/)** + **[Django REST Framework](https://www.django-rest-framework.org/)**
- **[SimpleJWT](https://django-rest-framework-simplejwt.readthedocs.io/)** — Autenticação
- **[PostgreSQL](https://www.postgresql.org/)** em produção (SQLite em desenvolvimento)

### Infra

- **[Docker](https://www.docker.com/)** e Docker Compose

---

## 🛠️ Rodando localmente

### Pré-requisitos

- [Docker](https://www.docker.com/) **ou** Python 3.12+ e Node.js 20+

### Com Docker

```bash
git clone https://github.com/VictorrMendes/psique.git
cd psique

cp .env.example .env
docker compose up --build
```

- Frontend: **http://localhost:3000**
- API: **http://localhost:8000/api/**

### Sem Docker

```bash
# Backend (na raiz do projeto)
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver

# Frontend (em outro terminal)
cd frontend
npm install
npm run dev
```

### Testes

```bash
python manage.py test backend.apps.clinic --settings=backend.config.settings   # backend
cd frontend && npm test                                                        # frontend
```

## 📝 Licença

Projeto privado — todos os direitos reservados.

---

<div align="center">

Desenvolvido por **Victor Mendes** 🚀

</div>
