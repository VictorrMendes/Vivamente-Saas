import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import MinhaPaginaPage from './MinhaPaginaPage.vue';
import { router } from '@/router';
import { mockLogin } from '@/test/mockLogin';

const DRAWING = 4;
const profile = { id: 7, user: 3, slug: 'ana', full_name: 'Ana Teste', bio: '', photo_url: '', is_public: true, specialties: [] };

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const service = { id: 5, name: 'Sessão online', description: '', duration_minutes: 50, price: '150.00', modality: 'ONLINE' };

async function renderPage(overrides: Record<string, unknown> = {}, { servicesFail = false } = {}) {
  const patches: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (init.method === 'PATCH') {
      const body = JSON.parse(String(init.body));
      patches.push(body);
      return json({ data: { ...profile, ...overrides, ...body, specialty_ids: [] } });
    }
    if (url.includes('/services')) {
      return servicesFail ? new Response('{}', { status: 500 }) : json({ data: [service], pagination: { page: 1, per_page: 100, total: 1, total_pages: 1 } });
    }
    if (url.includes('/specialties')) return json({ data: [], pagination: { page: 1, per_page: 100, total: 0, total_pages: 1 } });
    return json({ data: [{ ...profile, ...overrides }], pagination: { page: 1, per_page: 1, total: 1, total_pages: 1 } });
  }));
  setActivePinia(createPinia());
  mockLogin('THERAPIST');
  const wrapper = mount(MinhaPaginaPage, { attachTo: document.body, global: { plugins: [router] } });
  await flushPromises();
  return { wrapper, patches };
}

type Wrapper = Awaited<ReturnType<typeof renderPage>>['wrapper'];
const body = () => new DOMWrapper(document.body);
const dialog = () => body().find('[role="dialog"]');
const options = () => dialog().findAll('button[aria-pressed]');
const option = (start: string) => options().find((b) => b.text().startsWith(start))!;
const chosen = () => options().filter((b) => b.attributes('aria-pressed') === 'true').map((b) => b.text());
async function openPicker(wrapper: Wrapper) {
  await wrapper.findAll('button').find((b) => b.text() === 'Escolher avatar')!.trigger('click');
  await flushPromises();
}
const current = (wrapper: Wrapper) => wrapper.get('svg[data-current-avatar]').attributes('aria-label');
// A prévia é a página da Loja dentro de um iframe.
async function preview(wrapper: Wrapper) {
  const frame = wrapper.get('iframe');
  await frame.trigger('load');
  await flushPromises();
  return (frame.element as HTMLIFrameElement).contentDocument!.body;
}
const drawing = async (wrapper: Wrapper) => (await preview(wrapper)).querySelector('.portrait .professional-portrait > svg');
async function save(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit');
  await flushPromises();
}

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

describe('Minha Página: avatar', () => {
  it('mostra o atual e o botão; as opções só aparecem no modal', async () => {
    const { wrapper } = await renderPage({ avatar: null });

    expect(current(wrapper)).toContain('Sem avatar');
    expect(dialog().exists()).toBe(false);
    expect(wrapper.find('button[aria-pressed]').exists()).toBe(false);

    await openPicker(wrapper);
    expect(options()).toHaveLength(13);
    expect(chosen()).toEqual(['Sem avatar (poltrona vazia)']);
  });

  it('escolher no modal fecha, atualiza a miniatura e salva o número', async () => {
    const { wrapper, patches } = await renderPage({ avatar: null });

    await openPicker(wrapper);
    await option('Pele média, coque grisalho').trigger('click');
    await flushPromises();

    expect(dialog().exists()).toBe(false);
    expect(current(wrapper)).toContain('coque grisalho');
    expect((await drawing(wrapper))?.getAttribute('aria-label')).toContain('Ana Teste');
    await save(wrapper);
    expect(patches[0]?.avatar).toBe(3);
  });

  it('abre com o avatar que já estava salvo e fechar sem escolher não muda nada', async () => {
    const { wrapper, patches } = await renderPage({ avatar: DRAWING });

    await openPicker(wrapper);
    expect(chosen()).toEqual([expect.stringContaining('cabelo cacheado')]);
    await dialog().get('[aria-label="Fechar"]').trigger('click');
    await flushPromises();

    expect(dialog().exists()).toBe(false);
    await save(wrapper);
    expect(patches[0]?.avatar).toBe(DRAWING);
  });

  it('deixa voltar a ficar sem avatar', async () => {
    const { wrapper, patches } = await renderPage({ avatar: DRAWING });

    await openPicker(wrapper);
    await option('Sem avatar').trigger('click');
    await flushPromises();

    expect(await drawing(wrapper)).toBeNull();
    await save(wrapper);
    expect(patches[0]?.avatar).toBeNull();
  });

  it('a prévia acompanha o que está sendo editado, antes de salvar', async () => {
    const { wrapper, patches } = await renderPage({ avatar: DRAWING, registration: 'Registro de teste' });
    const page = await preview(wrapper);

    await wrapper.get('#my-bio').setValue('Texto ainda não salvo.');
    await flushPromises();

    const text = page.querySelector('main')!.textContent;
    expect(text).toContain('Texto ainda não salvo.');
    expect(text).toContain('Registro de teste');
    expect(text).toContain('Sessão online');
    expect(patches).toHaveLength(0);
  });

  it('avisa quando os atendimentos não carregam, em vez de fingir que não há', async () => {
    const { wrapper } = await renderPage({}, { servicesFail: true });

    expect(wrapper.get('[role="alert"]').text()).toContain('atendimentos');
  });

  it('avisa que a foto vale mais que o avatar', async () => {
    const { wrapper } = await renderPage({ avatar: DRAWING, photo_url: 'https://exemplo.invalid/ana.jpg' });

    expect(wrapper.text()).toContain('sua foto aparece no lugar do avatar');
  });
});
