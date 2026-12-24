import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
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
  const wrapper = mount(MinhaPaginaPage, { global: { plugins: [router] } });
  await flushPromises();
  return { wrapper, patches };
}

type Wrapper = Awaited<ReturnType<typeof renderPage>>['wrapper'];
const radios = (wrapper: Wrapper) => wrapper.findAll('input[type="radio"][name="avatar"]');
const radio = (wrapper: Wrapper, start: string) =>
  wrapper.findAll('label').find((l) => l.text().startsWith(start))!.get('input');
const checked = (wrapper: Wrapper, start: string) => (radio(wrapper, start).element as HTMLInputElement).checked;
const drawing = (wrapper: Wrapper) => wrapper.find('svg[data-preview-drawing]');
async function save(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit');
  await flushPromises();
}

afterEach(() => vi.unstubAllGlobals());

describe('Minha Página: desenho', () => {
  it('oferece os doze desenhos prontos e a opção de ficar sem', async () => {
    const { wrapper } = await renderPage({ avatar: null });

    expect(radios(wrapper)).toHaveLength(13);
    expect(checked(wrapper, 'Sem desenho')).toBe(true);
    expect(wrapper.text()).not.toContain('Montar desenho');
  });

  it('salva o número do desenho escolhido', async () => {
    const { wrapper, patches } = await renderPage({ avatar: null });

    await radio(wrapper, 'Pele média, coque grisalho').setValue();
    expect(drawing(wrapper).exists()).toBe(true);
    await save(wrapper);
    expect(patches[0]?.avatar).toBe(3);
  });

  it('abre com o desenho que já estava salvo', async () => {
    const { wrapper, patches } = await renderPage({ avatar: DRAWING });

    expect(checked(wrapper, 'Pele escura, cabelo cacheado')).toBe(true);
    await save(wrapper);
    expect(patches[0]?.avatar).toBe(DRAWING);
  });

  it('deixa voltar a ficar sem desenho', async () => {
    const { wrapper, patches } = await renderPage({ avatar: DRAWING });

    await radio(wrapper, 'Sem desenho').setValue();
    expect(drawing(wrapper).exists()).toBe(false);
    await save(wrapper);
    expect(patches[0]?.avatar).toBeNull();
  });

  it('avisa que a foto vale mais que o desenho', async () => {
    const { wrapper } = await renderPage({ avatar: DRAWING, photo_url: 'https://exemplo.invalid/ana.jpg' });

    expect(wrapper.text()).toContain('sua foto aparece no lugar do desenho');
  });
});
