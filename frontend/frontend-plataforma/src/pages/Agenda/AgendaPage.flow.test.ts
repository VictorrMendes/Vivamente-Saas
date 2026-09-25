import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import AgendaPage from './AgendaPage.vue';
import ToastHost from '@/components/ui/ToastHost.vue';
import { useAuthStore } from '@/stores/auth';
import { useToast } from '@/composables/useToast';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const page = (data: unknown[]) => ({ data, pagination: { page: 1, per_page: 100, total: data.length, total_pages: 1 } });
const today = new Date();
const appointment = (status: string, extra: Record<string, unknown> = {}) => ({
  id: 7, professional: 1, client: 42, service: null, package: null, starts_at: today.toISOString(),
  ends_at: new Date(today.getTime() + 3_000_000).toISOString(), status, modality: 'ONLINE', call_link: '',
  price: '150.00', notes: 'Antes', created_at: today.toISOString(), confirmation_requested_at: null, ...extra,
});

interface Call { url: string; method?: string; body?: Record<string, unknown> }

async function render(item: unknown) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.includes('/request-confirmation')) return Promise.resolve(json({ data: { whatsapp_url: 'https://wa.me/1', confirmation_url: 'http://x/#token=1' } }));
    if (url.includes('/appointments/7') && init?.method === 'PATCH') return Promise.resolve(json({ data: item }));
    if (url.includes('/clients')) return Promise.resolve(json(page([{ id: 42, name: 'Ana', email: '', phone: '11999999999', created_at: 'x' }])));
    return Promise.resolve(json(page(url.includes('/appointments') ? [item] : [])));
  }));
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/agenda', component: AgendaPage }, { path: '/clientes/:id', component: { template: '<div/>' } }] });
  router.push('/agenda');
  await router.isReady();
  const host = mount(ToastHost, { global: { plugins: [router] } });
  const wrapper = mount(AgendaPage, { global: { plugins: [router] } });
  await flushPromises();
  return { wrapper, host, calls };
}
const button = (wrapper: ReturnType<typeof mount>, label: string) => wrapper.findAll('button').find((b) => b.text() === label)!;
const inviteCalls = (calls: Call[]) => calls.filter((c) => c.url.includes('/request-confirmation'));

describe('AgendaPage — convite de confirmação e edição após o início', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useAuthStore().mockLogin('THERAPIST');
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    useToast().toasts.forEach((t) => useToast().dismiss(t.id));
    document.body.innerHTML = '';
  });

  it('primeiro convite: gera o link direto, sem perguntar', async () => {
    const { wrapper, calls } = await render(appointment('PENDING'));
    await button(wrapper, 'Solicitar confirmação').trigger('click');
    await flushPromises();
    expect(inviteCalls(calls)).toHaveLength(1);
    expect(document.body.textContent).not.toContain('Gerar novo link de confirmação');
  });

  it('já existe convite recente (link vale 48 h): pergunta antes de invalidar o anterior, e só gera se confirmar', async () => {
    const sentAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { wrapper, calls } = await render(appointment('PENDING', { confirmation_requested_at: sentAgo }));
    await button(wrapper, 'Solicitar confirmação').trigger('click');
    await flushPromises();
    expect(document.body.textContent).toContain('Gerar novo link de confirmação');
    expect(document.body.textContent).toContain('deixar de funcionar');
    expect(inviteCalls(calls)).toHaveLength(0);

    const confirm = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Gerar novo link')!;
    confirm.click();
    await flushPromises();
    expect(inviteCalls(calls)).toHaveLength(1);
  });

  it('convite antigo (link já expirou): gera direto, sem perguntar', async () => {
    const sentAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const { wrapper, calls } = await render(appointment('PENDING', { confirmation_requested_at: sentAgo }));
    await button(wrapper, 'Solicitar confirmação').trigger('click');
    await flushPromises();
    expect(inviteCalls(calls)).toHaveLength(1);
    expect(document.body.textContent).not.toContain('Gerar novo link de confirmação');
  });

  it('consulta concluída: Editar envia só observações e valor (o Back recusa o resto)', async () => {
    const { wrapper, calls } = await render(appointment('COMPLETED'));
    await button(wrapper, 'Editar').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('O atendimento já começou');

    await wrapper.find('textarea').setValue('Depois da sessão');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch.url).toContain('/appointments/7');
    expect(Object.keys(patch.body!).sort()).toEqual(['notes', 'price']);
    expect(patch.body).toMatchObject({ notes: 'Depois da sessão', price: '150.00' });
  });

  it('cancelar consulta: o diálogo confirma de verdade (PATCH /cancel) e avisa por toast', async () => {
    const { wrapper, host, calls } = await render(appointment('PENDING'));
    await button(wrapper, 'Cancelar consulta').trigger('click'); // item do menu: abre o diálogo
    await flushPromises();
    const confirm = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Cancelar consulta')!;
    confirm.click();
    await flushPromises();

    expect(calls.some((c) => c.method === 'PATCH' && c.url.endsWith('/appointments/7/cancel'))).toBe(true);
    expect(host.text()).toContain('Consulta cancelada.');
  });

  it('marcar falta: pede confirmação avisando que consome a sessão, e só então chama /no-show', async () => {
    const past = new Date(Date.now() - 2 * 3_600_000);
    const { wrapper, host, calls } = await render(appointment('CONFIRMED', {
      starts_at: past.toISOString(), ends_at: new Date(past.getTime() + 3_000_000).toISOString(),
    }));
    await button(wrapper, 'Marcar falta').trigger('click');
    await flushPromises();
    expect(document.body.textContent).toContain('consome uma sessão do pacote');
    expect(calls.some((c) => c.url.endsWith('/no-show'))).toBe(false);

    [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Registrar falta')!.click();
    await flushPromises();
    expect(calls.some((c) => c.method === 'PATCH' && c.url.endsWith('/appointments/7/no-show'))).toBe(true);
    expect(host.text()).toContain('Falta registrada. A sessão foi consumida.');
  });

  it('atualização lenta em segundo plano não desmonta o calendário (sem esqueleto por cima da agenda)', async () => {
    const { wrapper } = await render(appointment('PENDING'));
    expect(wrapper.find('.vc-container').exists()).toBe(true);
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {}))); // a próxima carga nunca responde
    window.dispatchEvent(new Event('focus'));
    await new Promise((r) => setTimeout(r, 350)); // passa do atraso de 300 ms do esqueleto
    await flushPromises();
    expect(wrapper.find('[aria-busy="true"]').exists()).toBe(false);
    expect(wrapper.find('.vc-container').exists()).toBe(true);
  });
});
