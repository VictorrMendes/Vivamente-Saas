import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { safeLoginRedirect } from './redirect';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/confirmar-sessao', name: 'confirmar-sessao', component: () => import('@/pages/Agenda/ConfirmationPage.vue') },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/pages/Login/LoginPage.vue'),
    },
    {
      path: '/esqueci-senha',
      name: 'esqueci-senha',
      component: () => import('@/pages/RecuperarSenha/EsqueciSenhaPage.vue'),
    },
    {
      path: '/redefinir-senha',
      name: 'redefinir-senha',
      component: () => import('@/pages/RecuperarSenha/RedefinirSenhaPage.vue'),
    },
    {
      path: '/',
      component: () => import('@/layouts/AppLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        { path: '', redirect: '/dashboard' },
        { path: 'dashboard', name: 'dashboard', component: () => import('@/pages/Dashboard/DashboardPage.vue') },
        { path: 'agenda', name: 'agenda', component: () => import('@/pages/Agenda/AgendaPage.vue') },
        { path: 'consultas/:id', name: 'consulta', component: () => import('@/pages/Agenda/SessionPage.vue'), props: true, meta: { roles: ['THERAPIST'], section: '/agenda' } },
        { path: 'leads', name: 'leads', component: () => import('@/pages/Leads/LeadsPage.vue') },
        { path: 'leads/:id', name: 'lead-detail', component: () => import('@/pages/Leads/LeadDetailPage.vue'), props: true },
        { path: 'clientes', name: 'clientes', component: () => import('@/pages/Clientes/ClientesPage.vue') },
        { path: 'clientes/:id', name: 'cliente-detail', component: () => import('@/pages/Clientes/ClienteDetailPage.vue'), props: true },
        {
          path: 'prontuarios',
          name: 'prontuarios',
          component: () => import('@/pages/Prontuarios/ProntuariosPage.vue'),
          meta: { roles: ['THERAPIST'] },
        },
        // Mesma ficha do cliente, mas dentro da seção Prontuários (menu e "Voltar").
        { path: 'prontuarios/:id', name: 'prontuario-paciente', component: () => import('@/pages/Clientes/ClienteDetailPage.vue'), props: true, meta: { roles: ['THERAPIST'] } },
        { path: 'servicos', name: 'servicos', component: () => import('@/pages/Servicos/ServicosPage.vue') },
        {
          path: 'institucional',
          name: 'institucional',
          component: () => import('@/pages/Institucional/InstitucionalPage.vue'),
          meta: { roles: ['ADMIN'] },
        },
        {
          path: 'profissionais',
          name: 'profissionais',
          component: () => import('@/pages/Profissionais/ProfissionaisPage.vue'),
          meta: { roles: ['ADMIN'] },
        },
        {
          path: 'profissionais/:id',
          name: 'profissional-detail',
          component: () => import('@/pages/Profissionais/ProfissionalDetailPage.vue'),
          props: true,
          meta: { roles: ['ADMIN'] },
        },
        {
          path: 'usuarios',
          name: 'usuarios',
          component: () => import('@/pages/Usuarios/UsuariosPage.vue'),
          meta: { roles: ['ADMIN'] },
        },
        {
          path: 'minha-pagina',
          name: 'minha-pagina',
          component: () => import('@/pages/MinhaPagina/MinhaPaginaPage.vue'),
          meta: { roles: ['THERAPIST'] },
        },
        { path: 'notificacoes', name: 'notificacoes', component: () => import('@/pages/Notificacoes/NotificacoesPage.vue') },
        { path: 'configuracoes', name: 'configuracoes', component: () => import('@/pages/Configuracoes/ConfiguracoesPage.vue') },
        { path: 'pacotes', name: 'pacotes', component: () => import('@/pages/Pacotes/PacotesPage.vue') },
        { path: 'financeiro', name: 'financeiro', component: () => import('@/pages/Financeiro/FinanceiroPage.vue') },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
});

// Um reload zera o idToken em memória, mas o refresh token pode continuar
// válido no cookie httpOnly - antes de mandar pro /login, tenta uma
// renovação silenciosa uma única vez por boot (não a cada navegação: só faz
// sentido tentar de novo depois de um login/logout, que já muda sessionVersion
// e portanto isAuthenticated por outro caminho). Guardamos a PROMESSA, não um
// booleano: uma segunda navegação que comece com a restauração em andamento
// espera a mesma promessa em vez de ver "sem sessão" e cair no /login.
let restorePromise: Promise<void> | undefined;

router.beforeEach(async (to) => {
  if (to.name === 'confirmar-sessao') return;
  const auth = useAuthStore();

  restorePromise ??= auth.isAuthenticated ? Promise.resolve() : auth.restoreSession();
  await restorePromise;

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.name === 'login' && auth.isAuthenticated) {
    return safeLoginRedirect(to.query.redirect);
  }

  if (to.meta.roles && (!auth.role || !to.meta.roles.includes(auth.role))) {
    return { name: 'dashboard' };
  }
});

export { router };
