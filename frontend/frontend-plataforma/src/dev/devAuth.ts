import type { UserRole } from '@/types/auth';
import type { OAuthSessionDto } from '@/services/api/oauth';
import { ApiError } from '@/services/api/errors';

// Login de dev pelo backdoor do Back (POST /api/v1/dev/fake-token, só DEBUG): loga de verdade contra o
// Back local com seed, sem Firebase. Chamado só atrás de `import.meta.env.DEV`: o build de produção
// não leva este módulo.

// Usuários fixos do seed_demo_data (backend/back/apps/professionals/management/
// commands/seed_demo_data.py) - uid/email precisam bater exatamente com o que
// foi semeado, porque o backdoor de dev faz update_or_create por firebase_uid.
const SEED_ACCOUNTS: Record<UserRole, { uid: string; email: string }> = {
  ADMIN: { uid: 'seed-admin-1', email: 'admin@vivamenteterapias.example.com' },
  THERAPIST: { uid: 'seed-therapist-1', email: 'camila.nogueira.rocha@vivamenteterapias.example.com' },
};

// O backdoor não emite cookie de refresh do Oauth, então um reload
// perderia a sessão. Guardamos apenas o PAPEL (nunca token) pra refazer o
// login de dev no boot. Some no logout.
const DEV_ROLE_KEY = 'vm-dev-backdoor-role';

export function readDevRole(): UserRole | null {
  try {
    const role = sessionStorage.getItem(DEV_ROLE_KEY);
    return role === 'ADMIN' || role === 'THERAPIST' ? role : null;
  } catch { return null; }
}

export function writeDevRole(role: UserRole | null) {
  try {
    if (role) sessionStorage.setItem(DEV_ROLE_KEY, role);
    else sessionStorage.removeItem(DEV_ROLE_KEY);
  } catch { /* storage indisponível: só perde a restauração de dev */ }
}

export async function fetchDevSession(role: UserRole): Promise<OAuthSessionDto> {
  const account = SEED_ACCOUNTS[role];
  const res = await fetch(`${import.meta.env.VITE_BACK_API_URL}/api/v1/dev/fake-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: account.uid, email: account.email, role }),
  });
  if (!res.ok) throw new ApiError(res.status, 'Não foi possível entrar com a conta de teste.');
  const body = (await res.json()) as { token: string; uid: string; email: string; role: UserRole };
  writeDevRole(role);
  return { idToken: body.token, expiresIn: 24 * 60 * 60, user: { id: body.uid, email: body.email, role: body.role } };
}
