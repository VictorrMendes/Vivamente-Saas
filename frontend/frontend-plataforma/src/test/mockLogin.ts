import type { UserRole } from '@/types/auth';
import { useAuthStore } from '@/stores/auth';

/** Sessão fake só para testes: síncrona e sem rede (usa a pinia ativa). */
export function mockLogin(role: UserRole = 'ADMIN') {
  useAuthStore().setSession({
    idToken: 'dev-mock-token',
    expiresIn: 3600,
    user: { id: 'mock-user', email: `${role.toLowerCase()}@vivamente.dev`, role },
  });
}
