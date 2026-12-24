import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { toQuery } from '@/lib/query';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { Client, NewClient } from '@/types/client';
import { useAction, useLoadState } from './useRequestState';

interface ClientsQuery {
  page?: number;
  search?: string;
}

export function useClients() {
  const clients = ref<Client[]>([]);
  const pagination = ref<PaginatedEnvelope<Client>['pagination'] | null>(null);
  const list = useLoadState();
  const save = useAction('Não foi possível salvar o cliente. Confira os dados e tente novamente.');

  const load = (params: ClientsQuery = {}) =>
    list.run(
      () => backApi<PaginatedEnvelope<Client>>(`/api/v1/clients?${toQuery({ page: params.page ?? 1, per_page: 10, search: params.search })}`),
      (res) => {
        clients.value = res.data;
        pagination.value = res.pagination;
      },
      'Não foi possível carregar os clientes. Tente novamente em instantes.',
    );

  /** Devolve o id do cliente criado, ou null se não conseguiu salvar. */
  async function create(client: NewClient) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Client>>('/api/v1/clients', { method: 'POST', body: JSON.stringify(client) }),
    );
    return res ? res.data.id : null;
  }

  return {
    clients,
    pagination,
    loading: list.loading,
    showLoading: list.showLoading,
    error: list.error,
    saving: save.pending,
    saveError: save.error,
    load,
    create,
  };
}
