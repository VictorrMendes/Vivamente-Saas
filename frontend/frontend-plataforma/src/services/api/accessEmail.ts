import { oauthApi } from './client';

/** Link de acesso que o ADMIN envia a outra pessoa: vai com o token, que o Oauth dispensa do captcha. */
export async function requestAccessEmail(email: string): Promise<boolean> {
  const res = await oauthApi<{ data?: { sent?: boolean } }>('/oauth/v1/password/forgot', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return res.data?.sent === true;
}
