import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captchaSiteKeyOf, mapOAuthSession, mapOAuthRefresh, requestOAuthLogin, requestOAuthLoginVerify,
  requestOAuthRefresh, requestPasswordForgot,
} from './oauth';

const sessionDto = {
  idToken: 'test-token', expiresIn: 3600,
  user: { id: '1', email: 'test@example.com', role: 'THERAPIST' as const },
};

describe('mapper OAuth — login', () => {
  it('desembrulha data, aceita meta e seleciona somente campos da sessão', () => {
    const result = mapOAuthSession({
      data: { ...sessionDto, internal: 'omit', user: { ...sessionDto.user, internal: 'omit' } },
      meta: { request_id: 'req-test', timestamp: '2026-09-05' },
    });
    expect(result).toEqual(sessionDto);
    expect(result.user).not.toBe(sessionDto.user);
  });

  it.each([
    undefined, null, {}, sessionDto, { data: null },
    { data: { ...sessionDto, idToken: '' } },
    { data: { ...sessionDto, expiresIn: 0 } },
    { data: { ...sessionDto, expiresIn: Infinity } },
    { data: { ...sessionDto, user: { ...sessionDto.user, role: 'UNKNOWN' } } },
  ])('rejeita respostas inválidas sem reter o payload (%#)', (body) => {
    expect(() => mapOAuthSession(body)).toThrow('Resposta de autenticação inválida');
    try { mapOAuthSession(body); } catch (error) {
      expect(error).toHaveProperty('body', undefined);
    }
  });
});

// Contrato real (backend/Oauth/apps/auth/serializers.py::RefreshResponseSerializer):
// o refresh só devolve idToken + expiresIn, nunca refreshToken nem user.
describe('mapper OAuth — refresh', () => {
  it('aceita o envelope mínimo do refresh (idToken + expiresIn, sem refreshToken/user)', () => {
    const result = mapOAuthRefresh({ data: { idToken: 'novo-token', expiresIn: 3600 } });
    expect(result).toEqual({ idToken: 'novo-token', expiresIn: 3600 });
  });

  it('ignora campos extras que o Back real não envia mais nessa resposta', () => {
    const result = mapOAuthRefresh({ data: { idToken: 'novo-token', expiresIn: 3600, refreshToken: 'nao-deveria-vir', user: {} } });
    expect(result).toEqual({ idToken: 'novo-token', expiresIn: 3600 });
  });

  it.each([
    undefined, null, {}, { data: null },
    { data: { idToken: '', expiresIn: 3600 } },
    { data: { idToken: 'tok', expiresIn: 0 } },
    { data: { expiresIn: 3600 } },
  ])('rejeita respostas de refresh inválidas (%#)', (body) => {
    expect(() => mapOAuthRefresh(body)).toThrow('Resposta de autenticação inválida');
  });
});

// O refresh token nunca passa por JS - vai/vem só via cookie httpOnly
// (Set-Cookie do Oauth). Sem credentials: 'include', o browser não manda
// nem aceita esse cookie em requisições cross-origin.
describe('requestOAuthLogin / requestOAuthRefresh — cookie httpOnly', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a senha devolve só o desafio do código', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { challengeId: 'desafio-1', expiresIn: 600 },
    }))));

    await expect(requestOAuthLogin({ email: 'a@a.com', senha: 'x' })).resolves.toEqual({ challengeId: 'desafio-1' });
  });

  it('recusa resposta de login sem desafio', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {} }))));

    await expect(requestOAuthLogin({ email: 'a@a.com', senha: 'x' })).rejects.toThrow('Resposta de autenticação inválida');
  });

  it('a conferência do código manda credentials: include, para o cookie de refresh ser aceito', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { idToken: 'tok', expiresIn: 3600, user: { id: '1', email: 'a@a.com', role: 'ADMIN' } },
    })));
    vi.stubGlobal('fetch', fetchMock);

    await requestOAuthLoginVerify({ challengeId: 'desafio-1', code: '123456' });

    expect(fetchMock.mock.calls[0]![1].credentials).toBe('include');
  });

  it('explica quando há tentativas demais', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 429 })));

    await expect(requestOAuthLoginVerify({ challengeId: 'd', code: '123456' })).rejects.toThrow('Muitas tentativas');
  });

  it('refresh manda credentials: include e nenhum corpo (o cookie vai sozinho)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { idToken: 'tok', expiresIn: 3600 } })));
    vi.stubGlobal('fetch', fetchMock);

    await requestOAuthRefresh();

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init.credentials).toBe('include');
    expect(init.body).toBeUndefined();
  });
});

describe('captcha em acesso estranho', () => {
  afterEach(() => vi.unstubAllGlobals());

  const refusal = () => new Response(JSON.stringify({ captchaSiteKey: 'chave-publica' }), { status: 403 });
  const calls = [
    ['login', () => requestOAuthLogin({ email: 'a@x.com', senha: 's', captchaToken: 'resolvido' })],
    ['esqueci a senha', () => requestPasswordForgot({ email: 'a@x.com', captchaToken: 'resolvido' })],
  ] as const;

  it.each(calls)('%s: envia o token e entende o pedido de captcha', async (_, call) => {
    const fetchMock = vi.fn().mockResolvedValue(refusal());
    vi.stubGlobal('fetch', fetchMock);

    const error = await call().catch((err: unknown) => err);

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toHaveProperty('captchaToken', 'resolvido');
    expect(captchaSiteKeyOf(error)).toBe('chave-publica');
    expect(error).toHaveProperty('message', 'Confirme que você não é um robô e envie de novo.');
  });

  it('um 403 sem chave não é pedido de captcha', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 403 })));

    const error = await requestOAuthLogin({ email: 'a@x.com', senha: 's' }).catch((err: unknown) => err);

    expect(captchaSiteKeyOf(error)).toBeNull();
  });
});

describe('requestOAuthLogin — segunda etapa desligada no Oauth', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('devolve a sessão e manda credentials: include, para o cookie de refresh ser aceito', async () => {
    const session = { idToken: 'tok', expiresIn: 3600, user: { id: '1', email: 'a@a.com', role: 'ADMIN' } };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: session })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestOAuthLogin({ email: 'a@a.com', senha: 'x' })).resolves.toEqual(session);
    expect(fetchMock.mock.calls[0]![1].credentials).toBe('include');
  });
});
