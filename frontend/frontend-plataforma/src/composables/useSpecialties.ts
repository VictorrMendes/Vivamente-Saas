import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { Specialty } from '@/types/specialty';
import { useAction, useLoadState } from './useRequestState';

/**
 * Qualquer autenticado lê; só ADMIN cria/edita/apaga (o Back garante isso —
 * aqui só refletimos o resultado, sem duplicar a checagem de role).
 */
export function useSpecialties() {
  const specialties = ref<Specialty[]>([]);
  const list = useLoadState();
  const save = useAction('Não foi possível criar a especialidade. Tente novamente.');

  const load = () =>
    list.run(
      () => backApi<PaginatedEnvelope<Specialty>>('/api/v1/specialties?per_page=100'),
      (res) => { specialties.value = res.data; },
      'Não foi possível carregar as especialidades. Tente novamente em instantes.',
    );

  /** Devolve a especialidade criada, ou null se não conseguiu criar. */
  async function create(name: string) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Specialty>>('/api/v1/specialties', { method: 'POST', body: JSON.stringify({ name }) }),
    );
    if (!res) return null;
    specialties.value.push(res.data);
    return res.data;
  }

  return {
    specialties,
    loading: list.loading,
    error: list.error,
    saving: save.pending,
    saveError: save.error,
    load,
    create,
  };
}
