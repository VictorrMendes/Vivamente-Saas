import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import SessionPage from './SessionPage.vue';
import { useAuthStore } from '@/stores/auth';

enableAutoUnmount(afterEach);

const json = (body: unknown) => new Response(JSON.stringify(body));
const appointment = (status: string, extra = {}) => ({
  id: 5, client: 9, professional: 1, status, starts_at: '2030-01-10T14:00:00Z', ends_at: '2030-01-10T14:50:00Z',
  started_at: '2030-01-10T14:00:00Z', finished_at: null, ...extra,
});

function stub(status: string) {
  return vi.fn((url: string, init?: RequestInit) => {
    if (url.includes('/clinical-records')) return Promise.resolve(json({ data: [], pagination: { page: 1, per_page: 1, total: 0, total_pages: 1 } }));
    if (url.includes('/clients/9')) return Promise.resolve(json({ data: { id: 9, name: 'Paciente Teste' } }));
    if (url.endsWith('/complete') && init?.method === 'PATCH') return Promise.resolve(json({ data: appointment('COMPLETED') }));
    return Promise.resolve(json({ data: appointment(status) }));
  });
}

async function render() {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/agenda', component: { template: '<div/>' } }, { path: '/consultas/:id', component: SessionPage, props: true },
    { path: '/clientes/:id', component: { template: '<div/>' } },
  ] });
  router.push('/consultas/5');
  await router.isReady();
  const w = mount({ template: '<RouterView />' }, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

describe('SessionPage — atendimento com cronômetro e prontuário', () => {
  beforeEach(() => { setActivePinia(createPinia()); useAuthStore().mockLogin('THERAPIST'); });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('mostra paciente e os 4 blocos do prontuário; campos ativos só em atendimento', async () => {
    vi.stubGlobal('fetch', stub('IN_PROGRESS'));
    const { w } = await render();
    expect(w.text()).toContain('Paciente Teste');
    for (const label of ['Evolução da sessão', 'Pontos importantes', 'Anotações corriqueiras', 'Pontos de atenção']) expect(w.text()).toContain(label);
    expect(w.findAll('textarea').every((t) => !(t.element as HTMLTextAreaElement).disabled)).toBe(true);
    expect(w.text()).toContain('Salvar e concluir consulta');
  });

  it('consulta concluída: prontuário só leitura e sem botões de salvar', async () => {
    vi.stubGlobal('fetch', stub('COMPLETED'));
    const { w } = await render();
    expect(w.findAll('textarea').every((t) => (t.element as HTMLTextAreaElement).disabled)).toBe(true);
    expect(w.text()).not.toContain('Salvar e concluir consulta');
  });

  it('não conclui sem preencher a evolução (não chama /complete)', async () => {
    const fetchMock = stub('IN_PROGRESS');
    vi.stubGlobal('fetch', fetchMock);
    const { w } = await render();
    await w.findAll('button').find((b) => b.text() === 'Salvar e concluir consulta')!.trigger('click');
    await flushPromises();
    expect(w.text()).toContain('Preencha a evolução');
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/complete'))).toBe(false);
  });

  it('troca paciente e prontuário ao navegar entre consultas na mesma tela', async () => {
    vi.stubGlobal('fetch', sessionFetch());
    const { w, router } = await render();
    expect(w.text()).toContain('Paciente 5');
    await router.push('/consultas/6');
    await flushPromises();
    expect(w.text()).toContain('Paciente 6');
    expect(w.text()).not.toContain('Paciente 5');
    expect(w.find('textarea').element.value).toBe('Evolução 6');
  });

  it('mantém a consulta e o rascunho se o terapeuta recusar sair sem salvar', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.stubGlobal('fetch', sessionFetch());
    const { w, router } = await render();
    await w.find('textarea').setValue('Anotação ainda não salva');
    await router.push('/consultas/6');
    await flushPromises();
    expect(confirm).toHaveBeenCalledOnce();
    expect(router.currentRoute.value.params.id).toBe('5');
    expect(w.find('textarea').element.value).toBe('Anotação ainda não salva');
  });

  it('descarta respostas atrasadas da consulta anterior', async () => {
    let finishOld!: (value: Response) => void;
    const normal = sessionFetch();
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/clinical-records?appointment=5')) return new Promise<Response>((resolve) => { finishOld = resolve; });
      return normal(url, init);
    }));
    const { w, router } = await render();
    await router.push('/consultas/6');
    await flushPromises();
    expect(w.text()).toContain('Paciente 6');
    finishOld(json({ data: [{ id: 50, content: 'Prontuário antigo' }] }));
    await flushPromises();
    expect(w.text()).toContain('Paciente 6');
    expect(w.find('textarea').element.value).toBe('Evolução 6');
  });

  it('falha ao concluir preserva o prontuário e permite repetir sem criar outro', async () => {
    const normal = sessionFetch();
    let attempts = 0;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith('/complete') && ++attempts === 1) {
        return Promise.resolve(new Response(JSON.stringify({ detail: 'Indisponível' }), { status: 503 }));
      }
      return normal(url, init);
    });
    vi.stubGlobal('fetch', fetchMock);
    const { w } = await render();
    await w.find('textarea').setValue('Anotação atualizada');
    const finish = () => w.findAll('button').find((b) => b.text() === 'Salvar e concluir consulta')!.trigger('click');
    await finish();
    await flushPromises();
    expect(w.text()).toContain('Suas anotações continuam nesta tela');
    expect(w.find('textarea').element.value).toBe('Anotação atualizada');
    await finish();
    await flushPromises();
    expect(w.text()).toContain('Consulta concluída e prontuário salvo');
    expect(fetchMock.mock.calls.filter(([url, init]) => url.endsWith('/clinical-records') && init?.method === 'POST')).toHaveLength(0);
    expect(fetchMock.mock.calls.filter(([url, init]) => url.endsWith('/clinical-records/50') && init?.method === 'PATCH')).toHaveLength(2);
  });
});

describe('SessionPage — limite do prontuário', () => {
  beforeEach(() => { setActivePinia(createPinia()); useAuthStore().mockLogin('THERAPIST'); });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('400 do Back ao salvar mostra a mensagem do limite com o nome do bloco, não o erro genérico', async () => {
    const base = stub('IN_PROGRESS');
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => (url.endsWith('/clinical-records') && init?.method === 'POST'
      ? Promise.resolve(new Response(JSON.stringify({ status: 400, detail: 'content: O bloco "evolucao" pode ter no máximo 50000 caracteres.' }), { status: 400 }))
      : base(url, init))));
    const { w } = await render();
    await w.find('textarea').setValue('Evolução');
    await w.findAll('button').find((b) => b.text() === 'Salvar e concluir consulta')!.trigger('click');
    await flushPromises();
    expect(w.text()).toContain('O bloco "Evolução da sessão" pode ter no máximo 50000 caracteres.');
    expect(w.text()).not.toContain('content:');
    expect(w.text()).not.toContain('Não foi possível salvar ou concluir');
  });
});

function sessionFetch() {
  return vi.fn((url: string, init?: RequestInit) => {
    const id = Number(url.match(/appointments\/(\d+)/)?.[1] ?? 5);
    if (url.includes('/clinical-records?')) {
      const appt = Number(new URL(url, 'http://test').searchParams.get('appointment'));
      return Promise.resolve(json({ data: [{ id: appt * 10, content: `Evolução ${appt}` }] }));
    }
    if (url.includes('/clinical-records/') && init?.method === 'PATCH') {
      return Promise.resolve(json({ data: { id: 50, content: JSON.parse(String(init.body)).content } }));
    }
    if (url.includes('/clients/')) {
      return Promise.resolve(json({ data: { id: Number(url.split('/').pop()), name: `Paciente ${Number(url.split('/').pop())}` } }));
    }
    return Promise.resolve(json({ data: appointment(url.endsWith('/complete') ? 'COMPLETED' : 'IN_PROGRESS', { id, client: id }) }));
  });
}
