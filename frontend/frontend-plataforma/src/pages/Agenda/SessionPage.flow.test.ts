import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import SessionPage from './SessionPage.vue';
import { useAuthStore } from '@/stores/auth';

// Salvamento automático, contexto da sessão anterior e correção do prontuário depois de concluir.
enableAutoUnmount(afterEach);

const json = (body: unknown) => new Response(JSON.stringify(body));
const appointment = (status: string) => ({
  id: 5, client: 9, professional: 1, status, starts_at: '2030-01-10T14:00:00Z', ends_at: '2030-01-10T14:50:00Z',
  started_at: '2030-01-10T14:00:00Z', finished_at: null,
});
const evolution = (text: string, extra: Record<string, string> = {}) =>
  JSON.stringify({ evolucao: text, pontosImportantes: '', anotacoesCorriqueiras: '', pontosAtencao: '', ...extra });

interface Call { method?: string; url: string; body?: { content?: string } }
interface FlowOptions { existing?: { id: number; content: string }; history?: unknown[]; post?: () => Promise<Response> }

function flowFetch(status: string, options: FlowOptions = {}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    calls.push({ method: init?.method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.includes('/clinical-records?client=')) return Promise.resolve(json({ data: options.history ?? [] }));
    if (url.includes('/clinical-records?appointment=')) return Promise.resolve(json({ data: options.existing ? [options.existing] : [] }));
    if (url.endsWith('/clinical-records') && init?.method === 'POST') {
      return options.post ? options.post() : Promise.resolve(json({ data: { id: 77, content: JSON.parse(String(init.body)).content } }));
    }
    if (url.includes('/clinical-records/') && init?.method === 'PATCH') {
      return Promise.resolve(json({ data: { id: Number(url.split('/').pop()), content: JSON.parse(String(init.body)).content } }));
    }
    if (url.includes('/clients/9')) return Promise.resolve(json({ data: { id: 9, name: 'Paciente Teste' } }));
    if (url.endsWith('/complete')) return Promise.resolve(json({ data: appointment('COMPLETED') }));
    return Promise.resolve(json({ data: appointment(status) }));
  });
  return { fetchMock, calls, writes: () => calls.filter((c) => c.method === 'POST' || c.method === 'PATCH') };
}

async function render() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/agenda', component: { template: '<div/>' } },
      { path: '/consultas/:id', component: SessionPage, props: true },
      { path: '/clientes/:id', component: { template: '<div/>' } },
    ],
  });
  router.push('/consultas/5');
  await router.isReady();
  const w = mount({ template: '<RouterView />' }, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

const button = (w: ReturnType<typeof mount>, label: string) => w.findAll('button').find((b) => b.text() === label)!;
const disabled = (w: ReturnType<typeof mount>) => w.findAll('textarea').map((t) => (t.element as HTMLTextAreaElement).disabled);

describe('SessionPage — salvamento automático', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useAuthStore().mockLogin('THERAPIST');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('salva sozinho a cada 30 s quando há alteração, sem travar a digitação, e depois usa PATCH', async () => {
    const flow = flowFetch('IN_PROGRESS');
    vi.stubGlobal('fetch', flow.fetchMock);
    const { w } = await render();
    await w.find('textarea').setValue('Paciente relatou melhora');
    expect(flow.writes()).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(30_000);
    await flushPromises();
    expect(flow.writes()).toHaveLength(1);
    expect(flow.writes()[0]).toMatchObject({ method: 'POST', body: { content: evolution('Paciente relatou melhora') } });
    expect(w.text()).toMatch(/Salvo automaticamente às \d{2}:\d{2}/);
    expect(disabled(w).every((d) => !d)).toBe(true);

    await vi.advanceTimersByTimeAsync(30_000); // nada mudou: não grava de novo
    expect(flow.writes()).toHaveLength(1);

    await w.find('textarea').setValue('Paciente relatou melhora e menos ansiedade');
    await vi.advanceTimersByTimeAsync(30_000);
    await flushPromises();
    expect(flow.writes().map((c) => c.method)).toEqual(['POST', 'PATCH']);
  });

  it('não grava sem a evolução preenchida (a regra da conclusão vale para o automático também), e sem alarde', async () => {
    const flow = flowFetch('IN_PROGRESS');
    vi.stubGlobal('fetch', flow.fetchMock);
    const { w } = await render();
    await w.findAll('textarea')[3]!.setValue('Só um ponto de atenção');
    await vi.advanceTimersByTimeAsync(60_000);
    await flushPromises();
    expect(flow.writes()).toHaveLength(0);
    expect(w.text()).not.toContain('Preencha a evolução'); // o aviso é só ao salvar de propósito
  });

  it('falha no automático avisa discretamente e o salvar manual continua funcionando', async () => {
    let fail = true;
    const flow = flowFetch('IN_PROGRESS', {
      post: () => Promise.resolve(fail ? new Response('{}', { status: 503 }) : json({ data: { id: 77, content: '' } })),
    });
    vi.stubGlobal('fetch', flow.fetchMock);
    const { w } = await render();
    await w.find('textarea').setValue('Anotação');
    await vi.advanceTimersByTimeAsync(30_000);
    await flushPromises();
    expect(w.text()).toContain('o salvamento automático falhou');

    fail = false;
    await w.find('form').trigger('submit.prevent'); // clique no botão de envio não submete um formulário fora do documento
    await flushPromises();
    expect(w.text()).toContain('Anotações salvas no prontuário.');
    expect(w.text()).not.toContain('o salvamento automático falhou');
  });

  it('salvar à mão com o automático em voo não duplica o prontuário: o segundo grava por cima (PATCH)', async () => {
    let releasePost!: (r: Response) => void;
    const flow = flowFetch('IN_PROGRESS', { post: () => new Promise<Response>((resolve) => { releasePost = resolve; }) });
    vi.stubGlobal('fetch', flow.fetchMock);
    const { w } = await render();
    await w.find('textarea').setValue('Primeira versão');
    await vi.advanceTimersByTimeAsync(30_000); // o automático começa e fica pendente
    await w.find('textarea').setValue('Segunda versão');
    await w.find('form').trigger('submit.prevent'); // clique no botão de envio não submete um formulário fora do documento
    await flushPromises();
    expect(flow.writes()).toHaveLength(1); // o manual espera na fila

    releasePost(json({ data: { id: 77, content: evolution('Primeira versão') } }));
    await flushPromises();
    expect(flow.writes().map((c) => c.method)).toEqual(['POST', 'PATCH']);
    expect(flow.writes()[1]!.body!.content).toBe(evolution('Segunda versão'));
  });
});

describe('SessionPage — sessão anterior e correção depois de concluir', () => {
  beforeEach(() => { setActivePinia(createPinia()); useAuthStore().mockLogin('THERAPIST'); });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('mostra na lateral os pontos de atenção e importantes da sessão anterior, ignorando o registro desta consulta e os posteriores', async () => {
    const flow = flowFetch('IN_PROGRESS', {
      history: [
        { id: 3, appointment: 5, recordedAt: '2030-01-10T14:30:00Z', content: evolution('desta consulta', { pontosAtencao: 'NAO-DEVE-APARECER-DESTA' }) },
        { id: 2, appointment: 8, recordedAt: '2030-02-01T10:00:00Z', content: evolution('futura', { pontosAtencao: 'NAO-DEVE-APARECER-POSTERIOR' }) },
        { id: 1, appointment: 4, recordedAt: '2030-01-03T10:00:00Z', content: evolution('anterior', { pontosAtencao: 'Cuidar do sono', pontosImportantes: 'Retomar exercício', anotacoesCorriqueiras: 'NAO-MOSTRAR-CORRIQUEIRA' }) },
      ],
    });
    vi.stubGlobal('fetch', flow.fetchMock);
    const { w } = await render();
    const aside = w.find('aside').text();
    expect(aside).toContain('Sessão anterior');
    expect(aside).toContain('Cuidar do sono');
    expect(aside).toContain('Retomar exercício');
    expect(aside).not.toContain('NAO-DEVE-APARECER');
    expect(aside).not.toContain('NAO-MOSTRAR');
  });

  it('sem sessão anterior não mostra a seção; falha ao buscar o histórico não impede abrir o atendimento', async () => {
    vi.stubGlobal('fetch', flowFetch('IN_PROGRESS').fetchMock);
    expect((await render()).w.text()).not.toContain('Sessão anterior');

    const failing = flowFetch('IN_PROGRESS');
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => (
      url.includes('/clinical-records?client=') ? Promise.reject(new Error('rede')) : failing.fetchMock(url, init)
    )));
    const { w } = await render();
    expect(w.text()).toContain('Paciente Teste');
    expect(w.text()).not.toContain('Não foi possível abrir');
  });

  it('consulta concluída: "Editar anotações" libera o prontuário e salva só o registro (sem concluir de novo)', async () => {
    const flow = flowFetch('COMPLETED', { existing: { id: 50, content: evolution('Versão original') } });
    vi.stubGlobal('fetch', flow.fetchMock);
    const { w } = await render();
    expect(disabled(w).every(Boolean)).toBe(true);

    await button(w, 'Editar anotações').trigger('click');
    expect(disabled(w).every((d) => !d)).toBe(true);
    await w.find('textarea').setValue('Versão corrigida');
    await w.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(flow.writes()).toHaveLength(1);
    expect(flow.writes()[0]).toMatchObject({ method: 'PATCH', url: expect.stringContaining('/clinical-records/50'), body: { content: evolution('Versão corrigida') } });
    expect(flow.calls.some((c) => c.url.endsWith('/complete'))).toBe(false);
    expect(w.text()).toContain('Alterações salvas no prontuário.');
    expect(disabled(w).every(Boolean)).toBe(true);
    expect(w.text()).not.toContain('Salvar e concluir consulta');
  });

  it('cancelar a correção volta ao texto salvo e trava os campos', async () => {
    const flow = flowFetch('COMPLETED', { existing: { id: 50, content: evolution('Versão original') } });
    vi.stubGlobal('fetch', flow.fetchMock);
    const { w } = await render();
    await button(w, 'Editar anotações').trigger('click');
    await w.find('textarea').setValue('Rascunho descartado');
    await button(w, 'Cancelar').trigger('click');

    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('Versão original');
    expect((w.find('textarea').element as HTMLTextAreaElement).disabled).toBe(true);
    expect(flow.writes()).toHaveLength(0);
  });
});
