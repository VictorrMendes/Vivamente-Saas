import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { toQuery } from '@/lib/query';
import type { PaginatedEnvelope } from '@/types/api';
import type { Lead, LeadStatus } from '@/types/lead';
import { useLoadState } from './useRequestState';

interface LeadsQuery {
  page?: number;
  status?: LeadStatus;
  search?: string;
}

export function useLeads() {
  const leads = ref<Lead[]>([]);
  const pagination = ref<PaginatedEnvelope<Lead>['pagination'] | null>(null);
  const list = useLoadState();

  const load = (params: LeadsQuery = {}) =>
    list.run(
      () => backApi<PaginatedEnvelope<Lead>>(
        `/api/v1/leads?${toQuery({ page: params.page ?? 1, per_page: 10, status: params.status, search: params.search })}`,
      ),
      (res) => {
        leads.value = res.data;
        pagination.value = res.pagination;
      },
      'Não foi possível carregar os leads. Tente novamente em instantes.',
    );

  return { leads, pagination, loading: list.loading, showLoading: list.showLoading, error: list.error, load };
}
