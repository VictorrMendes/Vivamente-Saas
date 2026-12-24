import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import MinhaPaginaPage from './MinhaPaginaPage.vue';
import { router } from '@/router';
import { mockLogin } from '@/test/mockLogin';

const DRAWING = 4;
const profile = { id: 7, user: 3, slug: 'ana', full_name: 'Ana Teste', bio: '', photo_url: '', is_public: true, specialties: [] };

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

async function renderPage(overrides: Record<string, unknown> = {}) {
  const patches: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (init.method === 'PATCH') {
      const body = JSON.parse(String(init.body));
      patches.push(body);
      return json({ data: { ...profile, ...overrides, ...body, specialty_ids: [] } });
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
const drawing = (wrapper: Wrapper) => wrapper.find('svg[data-preview-drawing]');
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
    expect(drawing(wrapper).exists()).toBe(true);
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

    expect(drawing(wrapper).exists()).toBe(false);
    await save(wrapper);
    expect(patches[0]?.avatar).toBeNull();
  });

  it('avisa que a foto vale mais que o avatar', async () => {
    const { wrapper } = await renderPage({ avatar: DRAWING, photo_url: 'https://exemplo.invalid/ana.jpg' });

    expect(wrapper.text()).toContain('sua foto aparece no lugar do avatar');
  });
});
