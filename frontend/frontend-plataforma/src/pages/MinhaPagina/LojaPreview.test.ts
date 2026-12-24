import { afterEach, describe, expect, it } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import storeSource from '../../../../frontend-loja/src/components/professional-storefront.tsx?raw';
import LojaPreview from './LojaPreview.vue';
import type { PreviewProfessional } from './LojaProfile.vue';

const professional: PreviewProfessional = {
  slug: 'ana',
  fullName: 'Ana Maria Teste',
  bio: 'Atendo adultos.',
  photoUrl: '',
  avatar: 3,
  registration: 'Registro de teste',
  specialties: [{ id: 1, name: 'Ansiedade' }],
  services: [{ id: 7, name: 'Sessão online', description: 'Uma hora.', modality: 'ONLINE' }],
};

enableAutoUnmount(afterEach);

async function preview(overrides: Partial<PreviewProfessional> = {}) {
  const wrapper = mount(LojaPreview, { attachTo: document.body, props: { professional: { ...professional, ...overrides } } });
  const frame = wrapper.get('iframe');
  await frame.trigger('load');
  await flushPromises();
  // Consultas nativas: o test-utils não reconhece elementos de outro documento.
  const body = () => (frame.element as HTMLIFrameElement).contentDocument!.body;
  const all = (selector: string) => [...body().querySelectorAll(selector)];
  const one = (selector: string) => body().querySelector(selector);
  // só o que a pessoa lê: o <style> injetado fica de fora
  const text = () => all('header, main').map((part) => part.textContent).join(' ');
  return { wrapper, frame, all, one, text };
}

describe('Prévia da página na Loja', () => {
  it('mostra o perfil como a Loja: cabeçalho, retrato, envelope, folha e bilhete', async () => {
    const { one, text } = await preview();

    for (const expected of ['vivamente', 'Entrar em contato', 'Ana Maria Teste', 'Registro de teste', 'Ansiedade', 'Atendo adultos.', 'Online', 'Sessão online', 'Como começar', 'Escrever uma mensagem →']) {
      expect(text()).toContain(expected);
    }
    expect(one('.professional-portrait > svg')?.getAttribute('aria-label')).toBe('Ilustração de Ana Maria Teste na poltrona, com um caderno');
  });

  it('leva os estilos da própria Loja para dentro do iframe', async () => {
    const { one } = await preview();
    const css = one('style')?.textContent ?? '';

    for (const rule of ['.site-header', '.mesa-funda', '.topGrid', '.envelope', '.professional-portrait', '--color-primary-600']) {
      expect(css).toContain(rule);
    }
    expect(css).not.toMatch(/:global\(|^@import/m);
    expect(document.head.innerHTML).not.toContain('.topGrid');
  });

  it('nenhum link sai da prévia', async () => {
    const { all, frame } = await preview();

    expect(all('a').length).toBeGreaterThan(5);
    expect(all('a[href]')).toHaveLength(0);
    expect(frame.attributes('sandbox')).toBe('allow-same-origin');
  });

  it('sem bio, serviços e especialidades, mostra os mesmos textos da Loja', async () => {
    const { one, text } = await preview({ bio: '', services: [], specialties: [], registration: '' });

    expect(text()).toContain('Conheça o trabalho deste profissional');
    expect(text()).toContain('Os atendimentos ainda não foram publicados');
    expect(one('[aria-label="Áreas de atuação"]')).toBeNull();
  });

  it('a foto vale mais que o avatar; sem os dois, poltrona com iniciais e caderno', async () => {
    const withPhoto = await preview({ photoUrl: 'data:image/png;base64,AAAA' });
    expect(withPhoto.one('.professional-portrait > img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');

    const empty = await preview({ avatar: null });
    expect(empty.one('.portrait-placeholder > span')?.textContent).toBe('AM');
    expect(empty.one('.portrait-placeholder [data-book]')).not.toBeNull();
  });

  it('acompanha a edição', async () => {
    const { wrapper, text } = await preview();

    await wrapper.setProps({ professional: { ...professional, bio: 'Texto novo.' } });
    expect(text()).toContain('Texto novo.');
  });

  // Guarda contra a cópia envelhecer: o que a Loja tem de bloco e de texto fixo tem de estar aqui.
  it('tem todos os blocos e textos fixos do perfil da Loja', async () => {
    const full = await preview();
    const empty = await preview({ bio: '', services: [], specialties: [], registration: '' });
    const classes = [...new Set([...storeSource.matchAll(/styles\.(\w+)/g)].map((match) => match[1]!))];
    const missing = classes.filter((name) => !full.one(`.${name}`) && !empty.one(`.${name}`));
    expect(classes.length).toBeGreaterThan(10);
    expect(missing).toEqual([]);

    const questions = storeSource.match(/const questions = \[([\s\S]*?)\n\];/)![1]!;
    const steps = [...storeSource.matchAll(/<li><b>([^<]+)<\/b> ([^<]+)<\/li>/g)].flatMap((match) => [match[1]!, match[2]!]);
    const texts = [...[...questions.matchAll(/"([^"]+)"/g)].map((match) => match[1]!), ...steps];
    expect(texts).toHaveLength(12);
    for (const text of texts) expect(full.text()).toContain(text);
  });
});
