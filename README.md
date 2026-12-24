<div align="center">

# 🌿 VivaMente — Plataforma de Gestão e Cuidado

> Uma plataforma integrada que conecta pessoas em busca de atendimento a profissionais da área terapêutica e simplifica a gestão de seus atendimentos.

![Status](https://img.shields.io/badge/Status-Em_Desenvolvimento-1D9E75?style=flat-square)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)
![Vue](https://img.shields.io/badge/Vue.js-3-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Django](https://img.shields.io/badge/Django-092E20?style=flat-square&logo=django)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

</div>

---

## 💡 Sobre o projeto

Encontrar um profissional da área terapêutica pode ser um processo difícil. Do outro lado, terapeutas precisam conciliar a captação de clientes, o controle de horários, os registros de atendimento e a gestão financeira, muitas vezes utilizando ferramentas separadas.

A **VivaMente** nasce para aproximar essas duas realidades, oferecendo um ambiente digital que conecta pessoas a profissionais e reúne as atividades essenciais da rotina terapêutica em uma única plataforma.

O projeto combina um site público de descoberta de profissionais com um sistema de gestão dedicado a terapeutas e administradores.

> Cuidar começa com uma boa conexão.

---

## 📌 Funcionalidades principais

### Para quem busca atendimento

| Funcionalidade | Descrição |
| --- | --- |
| 🔎 **Buscar terapeutas** | Encontre profissionais por nome ou especialidade. |
| 👤 **Perfil profissional** | Conheça a trajetória, especialidades, serviços e informações públicas de cada terapeuta. |
| 📅 **Solicitar atendimento** | Envie uma solicitação de atendimento indicando um horário de preferência. |
| 💬 **Contato institucional** | Solicite orientação sem precisar escolher previamente um profissional. |

O envio de uma solicitação inicia o contato com o profissional, sem confirmar automaticamente uma consulta.

### Para terapeutas e administradores

| Funcionalidade | Descrição |
| --- | --- |
| 📊 **Dashboard** | Visão geral da rotina de trabalho, indicadores e informações de acompanhamento. |
| 🗓️ **Agenda** | Gerenciamento de disponibilidade, sessões, agendamentos e confirmações. |
| 👥 **Clientes** | Cadastro e acompanhamento dos clientes. |
| 📋 **Prontuários** | Registros clínicos e acompanhamento da evolução das sessões, com acesso controlado. |
| 🎯 **Leads** | Gestão de solicitações, contato com interessados e conversão em clientes. |
| 💼 **Serviços e pacotes** | Cadastro de modalidades de atendimento e acompanhamento de pacotes de sessões. |
| 💳 **Financeiro** | Controle de pagamentos e informações financeiras. |
| 🌐 **Vitrine profissional** | Gerenciamento das informações apresentadas na página pública do terapeuta. |
| 🔔 **Notificações** | Acompanhamento de eventos e solicitações relevantes à rotina profissional. |
| 🔐 **Administração** | Gestão de profissionais, contatos institucionais e acesso por perfil. |

---

## 🧩 Ecossistema VivaMente

O repositório reúne quatro aplicações independentes e um design system compartilhado.

| Aplicação | Descrição | Tecnologia |
| --- | --- | --- |
| [**Loja**](./frontend/frontend-loja) | Site público, catálogo de terapeutas e solicitação de atendimento. | Next.js, React |
| [**Plataforma**](./frontend/frontend-plataforma) | Painel de gestão para profissionais e administradores. | Vue.js |
| [**Back**](./backend/back) | API responsável pelos dados e funcionalidades do negócio. | Django REST Framework |
| [**OAuth**](./backend/Oauth) | Serviço de identidade, autenticação, sessões e recuperação de acesso. | Django, Firebase |
| [**Cadência**](./frontend/design) | Design system compartilhado pelas interfaces da Loja e da Plataforma. | CSS, Tailwind CSS |

---

## 🚀 Stack tecnológica

### Frontend

- **[Next.js 16](https://nextjs.org/)** e **[React 19](https://react.dev/)** — site público.
- **[Vue.js 3](https://vuejs.org/)** e **[Vite](https://vite.dev/)** — plataforma administrativa.
- **[TypeScript](https://www.typescriptlang.org/)** e **[Tailwind CSS](https://tailwindcss.com/)**.
- **Pinia, Vue Router, Reka UI e Lucide** — estado, navegação e componentes.
- **Cadência** — identidade visual compartilhada.

### Backend

- **[Python](https://www.python.org/)** e **[Django](https://www.djangoproject.com/)** — serviços de negócio e identidade.
- **[Django REST Framework](https://www.django-rest-framework.org/)** — APIs REST.
- **[PostgreSQL](https://www.postgresql.org/)** — persistência de dados.
- **[Firebase Authentication](https://firebase.google.com/docs/auth)** — identidade e autenticação.
- **[Resend](https://resend.com/)** — integração de e-mail no serviço de identidade.

### Infraestrutura e qualidade

- **Docker e Docker Compose** — ambientes dos serviços backend.
- **GitHub Actions** — pipelines de testes e validação das quatro aplicações.
- **Vitest** e **Django Test Framework** — testes automatizados.
- **OpenAPI / Swagger** — documentação da API.

---

## 🛠️ Rodando localmente

### Pré-requisitos

- Git, Node.js 22+ e npm.
- Python 3.13 e PostgreSQL ou Docker Compose.
- Configuração de desenvolvimento do Firebase e das integrações necessárias.

```bash
git clone https://github.com/VictorrMendes/Vivamente-Saas.git
cd Vivamente-Saas
```

Cada aplicação possui dependências e variáveis de ambiente próprias. Configure seus arquivos `.env` com base nos respectivos `.env.example`, sem incluir credenciais no repositório.

### Loja

```bash
cd frontend/frontend-loja
npm ci
npm run dev
```

Utilize `MOCK_BACK=1` na configuração local para visualizar a Loja com dados fictícios sem executar o Back.

### Plataforma

Em outro terminal, a partir da raiz do repositório:

```bash
cd frontend/frontend-plataforma
npm ci
npm run dev
```

### Backend e OAuth

Os serviços [Back](./backend/back) e [OAuth](./backend/Oauth) possuem configurações Docker Compose próprias. Configure os bancos, as credenciais Firebase e a comunicação entre os serviços antes de iniciar.

| Aplicação | Endereço local padrão |
| --- | --- |
| Loja | http://localhost:3000 |
| Plataforma | http://localhost:5173 |
| Back | http://localhost:8000 |
| OAuth (Docker) | http://localhost:8001 |
---

<div align="center">

Desenvolvido por **Victor Mendes** 🚀

[GitHub](https://github.com/VictorrMendes) · [Portfólio](https://www.vmstorm.com.br)

_Tecnologia para aproximar pessoas e facilitar o cuidado._

</div>
