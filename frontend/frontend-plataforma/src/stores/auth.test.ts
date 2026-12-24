import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAuthStore } from './auth';
import { mockLogin } from '@/test/mockLogin';

describe('authStore — envelope do Oauth', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a senha não abre sessão; o código abre', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { challengeId: 'desafio-1', expiresIn: 600 } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        idToken: 'tok', expiresIn: 3600, user: { id: '1', email: 'admin@vivamente.dev', role: 'ADMIN' },
      } }))));
    const auth = useAuthStore();

    const { challengeId } = await auth.login('admin@vivamente.dev', 'senha123');
    expect(auth.isAuthenticated).toBe(false);
    await auth.verifyLoginCode(challengeId, '123456');

    expect(auth.idToken).toBe('tok');
    expect(auth.user?.email).toBe('admin@vivamente.dev');
    expect(auth.isAuthenticated).toBe(true);
  });

  it('não entra se a sessão for encerrada enquanto o código é conferido', async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => { resolve = done; })));
    const auth = useAuthStore();

    const verifying = auth.verifyLoginCode('desafio-1', '123456');
    auth.clearSession();
    resolve(new Response(JSON.stringify({ data: {
      idToken: 'late', expiresIn: 3600, user: { id: '1', email: 'a@a.com', role: 'ADMIN' },
    } })));

    await expect(verifying).rejects.toThrow('Sessão encerrada');
    expect(auth.isAuthenticated).toBe(false);
  });

  it('no refresh, atualiza só idToken e preserva user (contrato real do Back só devolve idToken+expiresIn; refreshToken vive num cookie httpOnly, nunca em memória JS)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { idToken: 'novo-token', expiresIn: 7200 } }), { status: 200 })),
    );

    const auth = useAuthStore();
    auth.$patch({
      idToken: 'antigo-token',
      user: { id: '1', email: 'test@example.com', role: 'THERAPIST' },
    });
    await auth.refresh();

    expect(auth.idToken).toBe('novo-token');
    expect(auth.user?.email).toBe('test@example.com');
    expect(auth.role).toBe('THERAPIST');
  });

  it('envia o campo "password" (não "senha") no corpo do login, conforme o serializer real do Oauth', async () => {
    let sentBody: unknown;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init: RequestInit) => {
        sentBody = JSON.parse(init.body as string);
        return Promise.resolve(new Response(JSON.stringify({ data: { challengeId: 'desafio-1', expiresIn: 600 } })));
      }),
    );

    const auth = useAuthStore();
    await auth.login('a@a.com', 'minhasenha');

    expect(sentBody).toEqual({ email: 'a@a.com', password: 'minhasenha' });
  });

  it('a conferência do código e o refresh mandam credentials: include, pro cookie httpOnly do refresh token ser aceito/enviado', async () => {
    // mockImplementation (não mockResolvedValue): cada Response só pode ter
    // o corpo lido uma vez - login() e refresh() cada um faz sua própria
    // chamada, precisam de instâncias de Response separadas.
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({
      data: { challengeId: 'desafio-1', idToken: 'tok', expiresIn: 3600, user: { id: '1', email: 'a@a.com', role: 'ADMIN' } },
    }), { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    const auth = useAuthStore();

    await auth.login('a@a.com', 'minhasenha');
    await auth.verifyLoginCode('desafio-1', '123456');
    await auth.refresh();

    // A etapa da senha (primeira chamada) não emite cookie.
    for (const call of fetchMock.mock.calls.slice(1)) {
      expect((call[1] as RequestInit).credentials).toBe('include');
    }
  });

  it('limpa a sessão imediatamente mesmo se logout remoto falhar', async () => {
    const auth = useAuthStore();
    mockLogin();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const logout = auth.logout();
    expect(auth.idToken).toBeNull();
    await expect(logout).resolves.toBeUndefined();
  });

  it.each([null, 'expired-token'])('solicita limpeza do cookie mesmo com token ausente ou expirado (%s)', async (token) => {
    const auth = useAuthStore();
    auth.$patch({ idToken: token });
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await auth.logout();
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toContain('/oauth/v1/logout');
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('Authorization')).toBe(token ? `Bearer ${token}` : null);
    expect(auth.idToken).toBeNull();
  });

  it('não restaura a sessão se logout ocorrer durante refresh', async () => {
    const auth = useAuthStore();
    mockLogin();
    let resolve!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => { resolve = done; })));
    const refreshing = auth.refresh();
    auth.clearSession();
    resolve(new Response(JSON.stringify({ data: { idToken: 'late-token', expiresIn: 3600 } })));
    await expect(refreshing).rejects.toThrow('Sessão encerrada');
    expect(auth.isAuthenticated).toBe(false);
  });

  it('não persiste tokens no armazenamento do navegador', async () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const auth = useAuthStore();
    mockLogin();
    auth.clearSession();
    expect(storage).not.toHaveBeenCalled();
    storage.mockRestore();
  });

  it('lança erro com mensagem legível (RFC 9457) em credenciais inválidas, nunca o JSON cru', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'E-mail ou senha inválidos.' }), { status: 401 })),
    );

    const auth = useAuthStore();
    await expect(auth.login('admin@vivamente.dev', 'errada')).rejects.toThrow('E-mail ou senha inválidos.');
    expect(auth.isAuthenticated).toBe(false);
  });
});

describe('authStore — loginWithDevBackdoor (diferente de mockLogin: autentica de verdade)', () => {
  beforeEach(() => setActivePinia(createPinia()));
  afterEach(() => vi.unstubAllGlobals());

  it('usa o token real devolvido pelo backdoor de dev do Back, não uma string inventada', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ token: 'jwt-de-verdade', uid: 'seed-admin-1', email: 'admin@vivamenteterapias.example.com', role: 'ADMIN' })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const auth = useAuthStore();

    await auth.loginWithDevBackdoor('ADMIN');

    expect(auth.idToken).toBe('jwt-de-verdade');
    expect(auth.isAuthenticated).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/api/v1/dev/fake-token');
    expect(JSON.parse(init.body)).toEqual({ uid: 'seed-admin-1', email: 'admin@vivamenteterapias.example.com', role: 'ADMIN' });
  });

  it('falha do backdoor não deixa uma sessão fake pela metade', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 403 })));
    const auth = useAuthStore();

    await expect(auth.loginWithDevBackdoor('ADMIN')).rejects.toThrow();
    expect(auth.isAuthenticated).toBe(false);
  });
});
