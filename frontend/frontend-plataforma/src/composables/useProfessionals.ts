import { normalizeProfessional, type ProfessionalResponse } from '@/types/professional';
import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { toQuery } from '@/lib/query';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { NewProfessional, Professional } from '@/types/professional';
import { useAction, useLoadState } from './useRequestState';

interface ProfessionalsQuery {
  page?: number;
  search?: string;
}

export function useProfessionals() {
  const professionals = ref<Professional[]>([]);
  const pagination = ref<PaginatedEnvelope<Professional>['pagination'] | null>(null);
  const list = useLoadState();
  const save = useAction('Não foi possível salvar o profissional. Confira os dados e tente novamente.');

  const load = (params: ProfessionalsQuery = {}) =>
    list.run(
      () => backApi<PaginatedEnvelope<ProfessionalResponse>>(
        `/api/v1/professionals?${toQuery({ page: params.page ?? 1, per_page: 10, search: params.search })}`,
      ),
      (res) => {
        professionals.value = res.data.map(normalizeProfessional);
        pagination.value = res.pagination;
      },
      'Não foi possível carregar os profissionais. Tente novamente em instantes.',
    );

  /** Devolve o id do profissional criado, ou null se não conseguiu salvar. */
  async function create(professional: NewProfessional) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<ProfessionalResponse>>('/api/v1/professionals', { method: 'POST', body: JSON.stringify(professional) }),
    );
    return res ? res.data.id : null;
  }

  return {
    professionals,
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
