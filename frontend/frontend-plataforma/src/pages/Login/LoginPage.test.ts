import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import LoginPage from './LoginPage.vue';
import { useAuthStore } from '@/stores/auth';
import { fakeTurnstile } from '@/test/fakeTurnstile';

function buildRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/login', name: 'login', component: LoginPage },
      { path: '/dashboard', name: 'dashboard', component: { template: '<div>dashboard</div>' } },
      { path: '/agenda', name: 'agenda', component: { template: '<div>agenda</div>' } },
    ],
  });
}

async function renderPage(path = '/login') {
  const router = buildRouter();
  router.push(path);
  await router.isReady();
  return mount(LoginPage, { global: { plugins: [router] }, attachTo: document.body });
}

// O modal é renderizado no <body>, fora da árvore do componente.
const modal = () => new DOMWrapper(document.body).find('[role="dialog"]');
const modalButton = (label: string) => modal().findAll('button').find((b) => b.text() === label)!;
const json = (data: unknown, status = 200) => new Response(JSON.stringify({ data }), { status });
const challenge = (id = 'desafio-1') => json({ challengeId: id, expiresIn: 600 });
const session = () => json({
  idToken: 'test-token', expiresIn: 3600,
  user: { id: '1', email: 'test@example.com', role: 'THERAPIST' },
});

async function submitPassword(wrapper: Awaited<ReturnType<typeof renderPage>>) {
  await wrapper.find('#email').setValue('test@example.com');
  await wrapper.find('#password').setValue('test-password');
  await wrapper.find('form').trigger('submit.prevent');
  await flushPromises();
}

async function submitCode(code: string) {
  await modal().find('#login-code').setValue(code);
  await modal().find('form').trigger('submit.prevent');
  await flushPromises();
}

enableAutoUnmount(afterEach);

describe('LoginPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renderiza os campos de e-mail, senha e o botão de entrar', async () => {
    const wrapper = await renderPage();
    expect(wrapper.find('#email').exists()).toBe(true);
    expect(wrapper.find('#password').exists()).toBe(true);
    expect(wrapper.find('button[type=submit]').text()).toContain('Entrar');
  });

  it('mostra estado de carregamento durante o login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    const wrapper = await renderPage();
    await wrapper.find('#email').setValue('pessoa@example.com');
    await wrapper.find('#password').setValue('senha-qualquer');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(wrapper.find('button[type=submit]').text()).toContain('Entrando');
    expect(wrapper.find('form').attributes('aria-busy')).toBe('true');
    expect(wrapper.find('button[type=submit]').attributes('disabled')).toBeDefined();
    await wrapper.find('form').trigger('submit.prevent');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('mostra mensagem de credenciais inválidas (RFC 9457)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'E-mail ou senha inválidos.' }), { status: 401 })),
    );
    const wrapper = await renderPage();
    await wrapper.find('#email').setValue('pessoa@example.com');
    await wrapper.find('#password').setValue('senha-errada');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(wrapper.text()).toContain('E-mail ou senha inválidos.');
    expect(wrapper.find('#email').attributes('aria-describedby')).toBe('login-error');
    expect(wrapper.find('#login-error').attributes('role')).toBe('alert');
  });

  it('depois da senha abre o modal do código, sem abrir sessão', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(challenge()));
    const wrapper = await renderPage();
    await submitPassword(wrapper);

    expect(modal().exists()).toBe(true);
    expect(modal().text()).toContain('test@example.com');
    expect(useAuthStore().isAuthenticated).toBe(false);
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/login');
  });

  it.each([
    ['/agenda?dia=2026-09-05#lista', '/agenda?dia=2026-09-05#lista'],
    ['//example.com', '/dashboard'],
  ])('com o código certo entra e volta ao destino permitido: %s', async (destination, expected) => {
    const fetchMock = vi.fn().mockResolvedValueOnce(challenge()).mockResolvedValueOnce(session());
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = await renderPage(`/login?redirect=${encodeURIComponent(destination)}`);
    await submitPassword(wrapper);
    await submitCode('123 456');

    expect(fetchMock.mock.calls[1]![0]).toContain('/oauth/v1/login/verify');
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ challengeId: 'desafio-1', code: '123456' });
    expect(useAuthStore().isAuthenticated).toBe(true);
    expect(wrapper.vm.$router.currentRoute.value.fullPath).toBe(expected);
  });

  it('código errado mostra o erro no modal e não entra', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(challenge()).mockResolvedValueOnce(json({}, 401)));
    const wrapper = await renderPage();
    await submitPassword(wrapper);
    await submitCode('000000');

    expect(modal().find('[role="alert"]').text()).toBe('Código inválido ou expirado.');
    expect(useAuthStore().isAuthenticated).toBe(false);
  });

  it('não confirma com menos de 6 dígitos', async () => {
    const fetchMock = vi.fn().mockResolvedValue(challenge());
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = await renderPage();
    await submitPassword(wrapper);
    await submitCode('12a4');

    expect(modalButton('Confirmar').attributes('disabled')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reenviar pede outro código e passa a usar o novo desafio', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(challenge('desafio-1'))
      .mockResolvedValueOnce(challenge('desafio-2'))
      .mockResolvedValueOnce(session());
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = await renderPage();
    await submitPassword(wrapper);
    await modalButton('Reenviar código').trigger('click');
    await flushPromises();

    expect(modal().find('[role="status"]').text()).toContain('novo código');
    await submitCode('123456');
    expect(JSON.parse(fetchMock.mock.calls[2]![1].body).challengeId).toBe('desafio-2');
  });

  it('cancelar fecha o modal sem entrar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(challenge()));
    const wrapper = await renderPage();
    await submitPassword(wrapper);
    await modalButton('Cancelar').trigger('click');
    await flushPromises();

    expect(modal().exists()).toBe(false);
    expect(useAuthStore().isAuthenticated).toBe(false);
  });

  it('mostra mensagem genérica em erro de conexão (backend fora do ar)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    );
    const wrapper = await renderPage();
    await wrapper.find('#email').setValue('pessoa@example.com');
    await wrapper.find('#password').setValue('senha-qualquer');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(wrapper.text()).toContain('Não foi possível entrar. Tente novamente.');
  });
});

describe('LoginPage: captcha em acesso estranho', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const demandCaptcha = () => new Response(JSON.stringify({ captchaSiteKey: 'chave-publica' }), { status: 403 });
  const sent = (fetchMock: ReturnType<typeof vi.fn>, call: number) => JSON.parse(fetchMock.mock.calls[call][1].body);
  const submit = (wrapper: Awaited<ReturnType<typeof renderPage>>) => wrapper.find('button[type=submit]');

  it('só mostra o captcha quando o servidor pede, e envia o token resolvido', async () => {
    const turnstile = fakeTurnstile();
    const fetchMock = vi.fn().mockResolvedValueOnce(demandCaptcha()).mockResolvedValueOnce(challenge());
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = await renderPage();
    expect(turnstile.render).not.toHaveBeenCalled();

    await submitPassword(wrapper);

    expect(turnstile.options!.sitekey).toBe('chave-publica');
    expect(wrapper.find('[role="alert"]').text()).toContain('não é um robô');
    expect(submit(wrapper).attributes('disabled')).toBeDefined();

    turnstile.solve('resolvido');
    await flushPromises();
    expect(submit(wrapper).attributes('disabled')).toBeUndefined();
    await submitPassword(wrapper);

    expect(sent(fetchMock, 1).captchaToken).toBe('resolvido');
    expect(modal().exists()).toBe(true);
    expect(turnstile.remove).toHaveBeenCalled();
  });

  it('desenha um widget novo quando a senha erra, porque o token vale uma vez', async () => {
    const turnstile = fakeTurnstile();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(demandCaptcha())
      .mockResolvedValueOnce(new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = await renderPage();
    await submitPassword(wrapper);
    turnstile.solve('resolvido');
    await flushPromises();

    await submitPassword(wrapper);

    expect(turnstile.render).toHaveBeenCalledTimes(2);
    expect(submit(wrapper).attributes('disabled')).toBeDefined();
  });

  it('volta ao formulário com o captcha quando o reenvio do código o exige', async () => {
    const turnstile = fakeTurnstile();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(challenge()).mockResolvedValueOnce(demandCaptcha()));
    const wrapper = await renderPage();
    await submitPassword(wrapper);

    await modalButton('Reenviar código').trigger('click');
    await flushPromises();

    expect(modal().exists()).toBe(false);
    expect(turnstile.render).toHaveBeenCalled();
    expect(wrapper.find('[role="alert"]').text()).toContain('não é um robô');
  });
});

describe('LoginPage — sem atalho de contas de teste', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('não lista contas de teste, e a antiga conta de dev passa pelo login do Oauth', async () => {
    setActivePinia(createPinia());
    const fetchMock = vi.fn().mockResolvedValue(challenge());
    vi.stubGlobal('fetch', fetchMock);
    const wrapper = await renderPage();
    await vi.dynamicImportSettled();

    expect(wrapper.text()).not.toContain('Contas de teste');
    await wrapper.find('#email').setValue('admin@vivamente.dev');
    await wrapper.find('#password').setValue('admin123');
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(String(fetchMock.mock.calls[0]![0])).toContain('/oauth/v1/login');
    wrapper.unmount();
  });
});

describe('LoginPage — segunda etapa desligada no Oauth', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('entra direto com e-mail e senha, sem modal de código', async () => {
    setActivePinia(createPinia());
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(session()));
    const wrapper = await renderPage();

    await submitPassword(wrapper);

    expect(modal().exists()).toBe(false);
    expect(useAuthStore().isAuthenticated).toBe(true);
    expect(wrapper.vm.$router.currentRoute.value.path).toBe('/dashboard');
    wrapper.unmount();
  });
});
