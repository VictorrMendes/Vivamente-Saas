import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { ApiError } from '@/services/api/errors';
import { fetchAllPages } from '@/lib/fetchAllPages';
import type { ApiEnvelope } from '@/types/api';
import type { NewPackagePlan, PackagePlan } from '@/types/package';
import { useAction, useLoadState } from './useRequestState';

// O Back serializa total_value como string decimal, igual em Packages.
function parsePlan(plan: PackagePlan): PackagePlan {
  return { ...plan, totalValue: Number(plan.totalValue) };
}

function toWirePlan(plan: NewPackagePlan) {
  return { ...plan, totalValue: plan.totalValue.toFixed(2) };
}

const byName = (a: PackagePlan, b: PackagePlan) => a.name.localeCompare(b.name);

// Recusa do Back (400) já vem em português e diz o que corrigir; qualquer outra falha, a mensagem genérica.
const saveFailed = (err: unknown) =>
  err instanceof ApiError && err.status === 400 ? err.message : 'Não foi possível salvar o pacote. Tente novamente.';

/** Catálogo de planos do profissional: só modelos (sem cliente). */
export function usePackagePlans() {
  const plans = ref<PackagePlan[]>([]);
  const list = useLoadState();
  const saveError = ref<string | null>(null);
  const save = useAction(saveFailed, saveError);
  const removal = useAction('Não foi possível excluir o pacote. Tente novamente.', saveError);

  const load = () =>
    list.run(
      () => fetchAllPages<PackagePlan>('/api/v1/package-plans'),
      (all) => { plans.value = all.map(parsePlan); },
      'Não foi possível carregar os pacotes. Tente novamente em instantes.',
    );

  /** Devolve o plano criado, ou null se não conseguiu salvar. */
  async function create(plan: NewPackagePlan) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<PackagePlan>>('/api/v1/package-plans', { method: 'POST', body: JSON.stringify(toWirePlan(plan)) }),
    );
    if (!res) return null;
    const created = parsePlan(res.data);
    plans.value = [...plans.value, created].sort(byName);
    return created;
  }

  async function update(id: number, plan: NewPackagePlan) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<PackagePlan>>(`/api/v1/package-plans/${id}`, { method: 'PATCH', body: JSON.stringify(toWirePlan(plan)) }),
    );
    if (!res) return false;
    const updated = parsePlan(res.data);
    plans.value = plans.value.map((p) => (p.id === id ? updated : p)).sort(byName);
    return true;
  }

  async function remove(id: number) {
    const removed = await removal.run(() => backApi<void>(`/api/v1/package-plans/${id}`, { method: 'DELETE' }), id);
    if (removed === null) return false;
    plans.value = plans.value.filter((p) => p.id !== id);
    return true;
  }

  return {
    plans,
    loading: list.loading,
    error: list.error,
    saving: save.pending,
    saveError,
    removingId: removal.pendingId,
    load,
    create,
    update,
    remove,
  };
}
