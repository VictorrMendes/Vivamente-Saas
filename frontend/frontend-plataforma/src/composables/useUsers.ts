import { ref } from 'vue';
import { oauthApi, ApiError } from '@/services/api/client';
import { requestPasswordForgot } from '@/services/api/oauth';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { ManagedUser, UserRole } from '@/types/auth';
import { useAction, useLoadState } from './useRequestState';

const PER_PAGE = 10;

/** Contas de acesso (Oauth), só para ADMIN. Quem protege o último administrador é o servidor. */
export function useUsers() {
  const users = ref<ManagedUser[]>([]);
  const pagination = ref<PaginatedEnvelope<ManagedUser>['pagination'] | null>(null);
  const busyId = ref<string | null>(null);
  const list = useLoadState();
  const action = useAction((error) => (error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.'));

  const load = (page = 1): Promise<void> =>
    list.run(
      () => oauthApi<PaginatedEnvelope<ManagedUser>>(`/oauth/v1/users?page=${page}&per_page=${PER_PAGE}`),
      (res) => {
        users.value = res.data;
        pagination.value = res.pagination;
      },
      'Não foi possível carregar os usuários. Tente novamente em instantes.',
    );

  async function change(id: string, path: string, body: { active: boolean } | { role: UserRole }): Promise<void> {
    busyId.value = id;
    const res = await action.run(() =>
      oauthApi<ApiEnvelope<ManagedUser>>(`/oauth/v1/users/${id}${path}`, { method: 'PATCH', body: JSON.stringify(body) }),
    );
    if (res) users.value = users.value.map((user) => (user.id === id ? res.data : user));
    busyId.value = null;
  }

  /** A conta nasce com senha aleatória que ninguém usa: a pessoa define a dela pelo e-mail. */
  async function create(email: string, role: UserRole): Promise<boolean> {
    const res = await action.run(() =>
      oauthApi<ApiEnvelope<ManagedUser>>('/oauth/v1/users', {
        method: 'POST',
        body: JSON.stringify({ email, role, password: crypto.randomUUID() }),
      }),
    );
    return res !== null;
  }

  async function sendAccessEmail(email: string): Promise<boolean> {
    try {
      return (await requestPasswordForgot({ email })).sent;
    } catch {
      return false;
    }
  }

  return {
    users,
    pagination,
    busyId,
    showLoading: list.showLoading,
    error: list.error,
    pending: action.pending,
    actionError: action.error,
    load,
    setActive: (id: string, active: boolean) => change(id, '', { active }),
    setRole: (id: string, role: UserRole) => change(id, '/role', { role }),
    create,
    sendAccessEmail,
  };
}
