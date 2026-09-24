import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

// Neste arquivo, router/index.ts SÓ é importado dinamicamente (nunca
// estaticamente) - o guard tenta a renovação silenciosa UMA vez por boot
// (flag no escopo do módulo); se o módulo já tivesse um binding estático
// aqui, vi.resetModules() não conseguiria forçar uma reavaliação de verdade
// pra resetar essa flag.
describe('router — restauração de sessão no boot (reload com cookie httpOnly válido)', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('reload com refresh válido restaura a sessão antes de decidir redirecionar', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(
      url.includes('/oauth/v1/me')
        ? new Response(JSON.stringify({ data: { id: '1', email: 'ana@x.com', role: 'THERAPIST' } }))
        : new Response(JSON.stringify({ data: { idToken: 'restaurado', expiresIn: 3600 } })),
    )));
    setActivePinia(createPinia());
    const { router } = await import('./index');
    const { useAuthStore } = await import('@/stores/auth');

    await router.push('/agenda');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('agenda');
    expect(useAuthStore().isAuthenticated).toBe(true);
  });

  it('reload sem sessão válida (refresh falha) mantém o redirect pro login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    setActivePinia(createPinia());
    const { router } = await import('./index');

    await router.push('/agenda');
    await router.isReady();

    expect(router.currentRoute.value.name).toBe('login');
    expect(router.currentRoute.value.query.redirect).toBe('/agenda');
  });

  it('reload de sessão do atalho de dev (sem cookie do Oauth) refaz o login de dev em vez de deslogar', async () => {
    sessionStorage.setItem('vm-dev-backdoor-role', 'THERAPIST');
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(
      url.includes('/dev/fake-token')
        ? new Response(JSON.stringify({ token: 'jwt-dev', uid: 'seed-therapist-1', email: 't@x.com', role: 'THERAPIST' }))
        : new Response('{}', { status: 401 }),
    )));
    setActivePinia(createPinia());
    const { router } = await import('./index');
    const { useAuthStore } = await import('@/stores/auth');

    await router.push('/agenda');

    expect(router.currentRoute.value.name).toBe('agenda');
    expect(useAuthStore().idToken).toBe('jwt-dev');
    sessionStorage.clear();
  });

  it('logout apaga a marca de dev: o próximo reload não reloga sozinho', async () => {
    sessionStorage.setItem('vm-dev-backdoor-role', 'ADMIN');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    setActivePinia(createPinia());
    const { useAuthStore } = await import('@/stores/auth');
    await useAuthStore().logout();
    expect(sessionStorage.getItem('vm-dev-backdoor-role')).toBeNull();
  });

  it('duas navegações durante a restauração esperam a mesma restauração e terminam autenticadas (não no login)', async () => {
    let releaseRefresh: (r: Response) => void = () => {};
    const refreshCalls: string[] = [];
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (url.includes('/oauth/v1/me')) {
        return Promise.resolve(new Response(JSON.stringify({ data: { id: '1', email: 'ana@x.com', role: 'THERAPIST' } })));
      }
      refreshCalls.push(url);
      return new Promise<Response>((resolve) => { releaseRefresh = resolve; });
    }));
    setActivePinia(createPinia());
    const { router } = await import('./index');
    const { useAuthStore } = await import('@/stores/auth');

    const first = router.push('/agenda');
    await vi.waitFor(() => expect(refreshCalls).toHaveLength(1)); // a restauração da 1ª navegação já está em voo
    const second = router.push('/dashboard'); // esta chega com a restauração ainda em andamento
    await new Promise((resolve) => setTimeout(resolve, 20)); // dá tempo do guard da 2ª rodar
    releaseRefresh(new Response(JSON.stringify({ data: { idToken: 'restaurado', expiresIn: 3600 } })));
    await Promise.allSettled([first, second]);
    await router.isReady();

    expect(refreshCalls).toHaveLength(1); // uma restauração só, não uma por navegação
    expect(router.currentRoute.value.name).toBe('dashboard');
    expect(useAuthStore().isAuthenticated).toBe(true);
  });
});
