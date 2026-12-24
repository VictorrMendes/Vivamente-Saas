import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import MinhaPaginaPage from './MinhaPaginaPage.vue';
import { router } from '@/router';
import { mockLogin } from '@/test/mockLogin';

// O que trafega no fio é snake_case; a tela trabalha com camelCase fora do desenho.
const DRAWING = { hair: 2, beard: 0, skin: 3, hair_color: 4, outfit: 1, chair: 2 };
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
const button = (wrapper: Wrapper, label: string) => wrapper.findAll('button').find((b) => b.text() === label);
const radio = (wrapper: Wrapper, group: string, label: string) =>
  wrapper.findAll('fieldset').find((f) => f.get('legend').text() === group)!
    .findAll('label').find((l) => l.text() === label)!.get('input');
const checked = (wrapper: Wrapper, group: string, label: string) => (radio(wrapper, group, label).element as HTMLInputElement).checked;
const drawing = (wrapper: Wrapper) => wrapper.find('svg[aria-label="Prévia do seu desenho"]');
async function save(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit');
  await flushPromises();
}

afterEach(() => vi.unstubAllGlobals());

describe('Minha Página: desenho', () => {
  it('monta um desenho do zero e salva as escolhas com os nomes do Back', async () => {
    const { wrapper, patches } = await renderPage({ avatar: null });
    expect(drawing(wrapper).exists()).toBe(false);

    await button(wrapper, 'Montar desenho')!.trigger('click');
    const before = drawing(wrapper).html();
    await radio(wrapper, 'Barba', 'Com barba').setValue();
    await radio(wrapper, 'Cor do cabelo', 'Loiro').setValue();
    expect(drawing(wrapper).html()).not.toBe(before);

    await save(wrapper);
    expect(patches[0]?.avatar).toEqual({ hair: 0, beard: 1, skin: 0, hair_color: 3, outfit: 0, chair: 0 });
  });

  it('abre com o desenho que já estava salvo', async () => {
    const { wrapper, patches } = await renderPage({ avatar: DRAWING });

    expect(checked(wrapper, 'Cabelo', 'Coque')).toBe(true);
    expect(checked(wrapper, 'Cor do cabelo', 'Ruivo')).toBe(true);
    await save(wrapper);
    expect(patches[0]?.avatar).toEqual(DRAWING);
  });

  it('remove o desenho', async () => {
    const { wrapper, patches } = await renderPage({ avatar: DRAWING });

    await button(wrapper, 'Remover desenho')!.trigger('click');
    expect(drawing(wrapper).exists()).toBe(false);
    await save(wrapper);
    expect(patches[0]?.avatar).toBeNull();
  });

  it('avisa que a foto vale mais que o desenho', async () => {
    const { wrapper } = await renderPage({ avatar: DRAWING, photo_url: 'https://exemplo.invalid/ana.jpg' });

    expect(wrapper.text()).toContain('sua foto aparece no lugar do desenho');
  });
});
