import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import UsuariosPage from './UsuariosPage.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import { router } from '@/router';
import { mockLogin } from '@/test/mockLogin';

const me = { id: 'mock-user', email: 'admin@vivamente.dev', role: 'ADMIN', active: true };
const ana = { id: 'uid-ana', email: 'ana@teste.com', role: 'THERAPIST', active: true };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
type Call = { url: string; method: string; body?: Record<string, unknown> };

function stubApi(reply: (call: Call) => Response | undefined = () => undefined) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const call = { url, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    const custom = reply(call);
    if (custom) return custom;
    if (call.method === 'GET') return json({ data: [me, ana], pagination: { page: 1, per_page: 10, total: 2, total_pages: 1 } });
    if (url.endsWith('/password/forgot')) return json({ data: { sent: true } });
    return json({ data: { ...ana, ...call.body } });
  }));
  return calls;
}

async function renderPage() {
  setActivePinia(createPinia());
  mockLogin('ADMIN');
  const wrapper = mount(UsuariosPage);
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof renderPage>>;
const row = (wrapper: Wrapper, email: string) => wrapper.findAll('li').find((li) => li.text().includes(email))!;
const button = (scope: Wrapper | ReturnType<typeof row>, label: string) => scope.findAll('button').find((b) => b.text() === label);
async function confirm(wrapper: Wrapper) {
  wrapper.findComponent(ConfirmDialog).vm.$emit('confirm');
  await flushPromises();
}

describe('UsuariosPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a rota é só do ADMIN', () => {
    expect(router.resolve('/usuarios').meta.roles).toEqual(['ADMIN']);
  });

  it('a própria conta não oferece desativar nem trocar papel', async () => {
    stubApi();
    const wrapper = await renderPage();
    const mine = row(wrapper, me.email);
    expect(mine.text()).toContain('Você');
    expect(button(mine, 'Desativar')).toBeUndefined();
    expect(button(mine, 'Tornar terapeuta')).toBeUndefined();
    expect(button(row(wrapper, ana.email), 'Desativar')).toBeDefined();
  });

  it('desativa só depois de confirmar', async () => {
    const calls = stubApi();
    const wrapper = await renderPage();
    await button(row(wrapper, ana.email), 'Desativar')!.trigger('click');
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

    await confirm(wrapper);

    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ body: { active: false } });
    expect(calls.find((c) => c.method === 'PATCH')!.url).toMatch(/\/oauth\/v1\/users\/uid-ana$/);
    expect(row(wrapper, ana.email).text()).toContain('Desativado');
    expect(button(row(wrapper, ana.email), 'Reativar')).toBeDefined();
  });

  it('troca o papel, avisando que o administrador deixa de ver prontuários', async () => {
    const calls = stubApi();
    const wrapper = await renderPage();
    await button(row(wrapper, ana.email), 'Tornar administrador')!.trigger('click');
    expect(wrapper.findComponent(ConfirmDialog).props('description')).toContain('prontuários');

    await confirm(wrapper);

    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ body: { role: 'ADMIN' } });
    expect(calls.find((c) => c.method === 'PATCH')!.url).toMatch(/\/users\/uid-ana\/role$/);
    expect(row(wrapper, ana.email).text()).toContain('Administrador');
  });

  it('mostra a recusa do servidor e mantém o estado', async () => {
    stubApi((call) => (call.method === 'PATCH' ? json({ detail: 'Sua conta não é mais a de um administrador ativo.' }, 403) : undefined));
    const wrapper = await renderPage();
    await button(row(wrapper, ana.email), 'Desativar')!.trigger('click');
    await confirm(wrapper);
    expect(wrapper.find('[role="alert"]').text()).toContain('não é mais a de um administrador ativo');
    expect(row(wrapper, ana.email).text()).toContain('Ativo');
  });

  it('cria a conta sem o ADMIN escolher senha e envia o e-mail de acesso', async () => {
    const calls = stubApi();
    const wrapper = await renderPage();
    await button(wrapper, '+ Novo usuário')!.trigger('click');
    await wrapper.find('#user-email').setValue('  nova@teste.com ');
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    const created = calls.find((c) => c.method === 'POST' && c.url.endsWith('/oauth/v1/users'))!;
    expect(created.body).toMatchObject({ email: 'nova@teste.com', role: 'THERAPIST' });
    expect(String(created.body!.password).length).toBeGreaterThanOrEqual(32);
    expect(calls.find((c) => c.url.endsWith('/password/forgot'))!.body).toEqual({ email: 'nova@teste.com' });
    expect(wrapper.find('form').exists()).toBe(false);
  });

  it('e-mail de acesso que falha não esconde que a conta foi criada', async () => {
    stubApi((call) => (call.url.endsWith('/password/forgot') ? json({}, 502) : undefined));
    const wrapper = await renderPage();
    await button(wrapper, '+ Novo usuário')!.trigger('click');
    await wrapper.find('#user-email').setValue('nova@teste.com');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[role="status"]').text()).toContain('Conta criada, mas o e-mail de acesso não foi enviado');
  });

  it('erro ao listar aparece na tela, sem virar lista vazia', async () => {
    stubApi((call) => (call.method === 'GET' ? json({}, 500) : undefined));
    const wrapper = await renderPage();
    expect(wrapper.find('[role="alert"]').text()).toContain('Não foi possível carregar os usuários');
    expect(wrapper.text()).not.toContain('Nenhum usuário');
  });
});
