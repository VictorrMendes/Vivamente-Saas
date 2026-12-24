import { defineStore } from 'pinia';
import type { AuthUser, UserRole } from '@/types/auth';
import { ApiError } from '@/services/api/errors';
import {
  mapOAuthSession,
  requestOAuthLogin,
  requestOAuthLoginVerify,
  requestOAuthMe,
  requestOAuthRefresh,
  type LoginChallengeDto,
  type OAuthSessionDto,
} from '@/services/api/oauth';
import { fetchDevSession, readDevRole, writeDevRole } from '@/dev/devAuth';

const OAUTH_URL = import.meta.env.VITE_OAUTH_API_URL as string;

// Promises fora do estado reativo, isoladas por store/sessão.
const refreshes = new WeakMap<object, { version: number; promise: Promise<void> }>();

export const useAuthStore = defineStore('auth', {
  state: () => ({
    // idToken em memória apenas — nunca localStorage (risco de XSS). O
    // refreshToken nem chega a existir aqui: o Oauth emite ele como cookie
    // httpOnly (Set-Cookie em /oauth/v1/login/verify), nunca legível por JS.
    idToken: null as string | null,
    user: null as AuthUser | null,
    sessionVersion: 0,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.idToken && state.user),
    role: (state): UserRole | null => state.user?.role ?? null,
  },
  actions: {
    /** Primeira etapa: senha. Não abre sessão; devolve o desafio do código enviado por e-mail. */
    async login(email: string, senha: string, captchaToken = ''): Promise<LoginChallengeDto> {
      if (!email.trim() || !senha) {
        throw new ApiError(400, 'Informe seu e-mail e sua senha.');
      }
      this.clearSession();
      return requestOAuthLogin({ email: email.trim(), senha, captchaToken });
    },

    async verifyLoginCode(challengeId: string, code: string): Promise<void> {
      const version = this.sessionVersion;
      const session = await requestOAuthLoginVerify({ challengeId, code });
      if (version !== this.sessionVersion) throw new ApiError(401, 'Sessão encerrada.');
      this.setSession(session);
    },

    async refresh() {
      const version = this.sessionVersion;
      const existing = refreshes.get(this);
      if (existing?.version === version) return existing.promise;
      const promise = (async () => {
        try {
          // O refresh token vai sozinho no cookie httpOnly — o front nunca
          // sabe se existe um válido, só tenta e trata falha como "sem sessão".
          const refreshed = await requestOAuthRefresh();
          if (version !== this.sessionVersion) throw new ApiError(401, 'Sessão encerrada.');
          this.idToken = refreshed.idToken;
          // Reload de verdade: nada em memória, `user` nunca veio no corpo
          // do refresh — sem isso, isAuthenticated (idToken && user) nunca
          // fica true e a sessão nunca é considerada restaurada.
          if (!this.user) {
            this.user = await requestOAuthMe(refreshed.idToken);
            if (version !== this.sessionVersion) throw new ApiError(401, 'Sessão encerrada.');
          }
        } catch (error) {
          if (version === this.sessionVersion) this.clearSession();
          throw error;
        } finally {
          if (refreshes.get(this)?.version === version) refreshes.delete(this);
        }
      })();
      refreshes.set(this, { version, promise });
      return promise;
    },

    /** Boot/reload: refresh via cookie httpOnly; em dev, cai pro backdoor se foi ele que logou. */
    async restoreSession() {
      const devRole = import.meta.env.DEV ? readDevRole() : null;
      try {
        await this.refresh();
      } catch {
        if (devRole) await this.loginWithDevBackdoor(devRole).catch(() => {});
      }
    },

    async logout() {
      const token = this.idToken;
      if (import.meta.env.DEV) writeDevRole(null);
      this.clearSession();
      try {
        await fetch(`${OAUTH_URL}/oauth/v1/logout`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: AbortSignal.timeout(10000),
          // Aceita o Set-Cookie que apaga o refresh, mesmo sem idToken.
          // O cookie tem path /refresh e não precisa ser enviado ao logout.
          credentials: 'include',
        });
      } catch {
        // A indisponibilidade do OAuth não impede encerrar a sessão local.
      }
    },

    setSession(input: OAuthSessionDto) {
      const data = mapOAuthSession({ data: input });
      this.sessionVersion += 1;
      this.idToken = data.idToken;
      this.user = data.user;
    },

    clearSession() {
      this.sessionVersion += 1;
      this.idToken = null;
      this.user = null;
    },

    /** Só em dev: login pelo backdoor do Back (ver dev/devAuth.ts); usado pela tela de login. */
    async loginWithDevBackdoor(role: UserRole = 'ADMIN') {
      if (!import.meta.env.DEV) return;
      this.setSession(await fetchDevSession(role));
    },
  },
});
