import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import ConfiguracoesPage from './ConfiguracoesPage.vue';
import { useAuthStore } from '@/stores/auth';
import { mockLogin } from '@/test/mockLogin';

const json = (body: unknown) => new Response(JSON.stringify(body));
const clickButton = (label: string) =>
  [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!.click();

async function render() {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/configuracoes', component: ConfiguracoesPage },
    { path: '/login', name: 'login', component: { template: '<div/>' } },
  ] });
  router.push('/configuracoes');
  await router.isReady();
  const w = mount({ template: '<RouterView />' }, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w, router };
}

describe('ConfiguracoesPage — encerrar todas as sessões', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLogin('THERAPIST');
    fetchMock = vi.fn((url: string) => Promise.resolve(url.endsWith('/api/v1/me')
      ? json({ data: { id: 1, firebaseUid: 'u', email: 't@example.com', role: 'THERAPIST', active: true } })
      : json({ data: { revoked: true } })));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

  const revokeCalls = () => fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/oauth/v1/tokens/revoke'));

  it('pede confirmação, revoga no OAuth, desloga e vai para o login', async () => {
    const { w, router } = await render();
    clickButton('Encerrar todas as sessões');
    await flushPromises();
    expect(revokeCalls()).toHaveLength(0); // só abriu a confirmação
    clickButton('Encerrar sessões');
    await flushPromises();
    expect(revokeCalls()).toHaveLength(1);
    expect(revokeCalls()[0][1]).toMatchObject({ method: 'POST' });
    expect(useAuthStore().isAuthenticated).toBe(false);
    expect(router.currentRoute.value.name).toBe('login');
    w.unmount();
  });

  it.each([500, 503])('revogação falhou (%i): mostra o erro, continua logado e na mesma tela', async (status) => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(url.endsWith('/api/v1/me')
      ? json({ data: { id: 1, firebaseUid: 'u', email: 't@example.com', role: 'THERAPIST', active: true } })
      : new Response(JSON.stringify({ detail: 'erro interno' }), { status })));
    const { w, router } = await render();
    clickButton('Encerrar todas as sessões');
    await flushPromises();
    clickButton('Encerrar sessões');
    await flushPromises();
    expect(revokeCalls()).toHaveLength(1);
    expect(w.text()).toContain('Não foi possível encerrar as sessões. Tente novamente.');
    expect(useAuthStore().isAuthenticated).toBe(true);
    expect(router.currentRoute.value.path).toBe('/configuracoes');
    w.unmount();
  });

  it('cancelar não revoga nada', async () => {
    const { w } = await render();
    clickButton('Encerrar todas as sessões');
    await flushPromises();
    clickButton('Cancelar');
    await flushPromises();
    expect(revokeCalls()).toHaveLength(0);
    expect(useAuthStore().isAuthenticated).toBe(true);
    w.unmount();
  });
});
