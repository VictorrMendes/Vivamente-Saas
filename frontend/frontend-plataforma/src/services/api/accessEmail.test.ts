import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { mockLogin } from '@/test/mockLogin';
import { requestAccessEmail } from './accessEmail';

describe('requestAccessEmail', () => {
  beforeEach(() => setActivePinia(createPinia()));
  afterEach(() => vi.unstubAllGlobals());

  it('envia com o token do administrador, que o Oauth dispensa do captcha', async () => {
    mockLogin('ADMIN');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { sent: true } })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestAccessEmail('nova@teste.com')).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/oauth/v1/password/forgot');
    expect(init.headers.get('Authorization')).toMatch(/^Bearer .+/);
    expect(JSON.parse(init.body)).toEqual({ email: 'nova@teste.com' });
  });
});
