import { computed, ref } from 'vue';
import { backApi } from '@/services/api/client';
import { ApiError } from '@/services/api/errors';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { toQuery } from '@/lib/query';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { NewPackage, Package, PackagePatch } from '@/types/package';
import { useAction, useLoadState } from './useRequestState';

// O Back serializa total_value como string decimal, igual price em Services.
function parseValue(pkg: Package): Package {
  return { ...pkg, totalValue: Number(pkg.totalValue) };
}

function toWireValue<T extends { totalValue?: number }>(input: T) {
  return { ...input, totalValue: input.totalValue != null ? input.totalValue.toFixed(2) : undefined };
}

interface PackagesQuery {
  page?: number;
  perPage?: number;
  client?: number;
  status?: Package['status'];
}

// Recusa do Back (400) já vem em português e diz o que corrigir; qualquer outra falha, a mensagem genérica.
const assignFailed = (err: unknown) =>
  err instanceof ApiError && err.status === 400 ? err.message : 'Não foi possível atribuir o plano. Tente novamente.';

export function usePackages() {
  const packages = ref<Package[]>([]);
  const pagination = ref<PaginatedEnvelope<Package>['pagination'] | null>(null);
  const list = useLoadState();
  const saveError = ref<string | null>(null);
  const save = useAction('Não foi possível salvar o pacote. Tente novamente.', saveError);
  const assignment = useAction(assignFailed, saveError);
  const removal = useAction('Não foi possível excluir o pacote. Tente novamente.', saveError);

  // client/status são suportados pelo filterset_fields real do PackageViewSet — vão na query.
  const load = (params: PackagesQuery = {}) =>
    list.run(
      () => backApi<PaginatedEnvelope<Package>>(
        `/api/v1/packages?${toQuery({ page: params.page ?? 1, per_page: params.perPage ?? 10, client: params.client, status: params.status })}`,
      ),
      (res) => {
        packages.value = res.data.map(parseValue);
        pagination.value = res.pagination;
      },
      'Não foi possível carregar os pacotes. Tente novamente em instantes.',
    );

  // Todos os pacotes (sem paginar): quem escolhe o pacote de um cliente entre todos precisa da lista inteira.
  const loadAll = (params: Pick<PackagesQuery, 'client' | 'status'> = {}) =>
    list.run(
      () => fetchAllPages<Package>(`/api/v1/packages?${toQuery({ client: params.client, status: params.status })}`),
      (all) => { packages.value = all.map(parseValue); },
      'Não foi possível carregar os pacotes. Tente novamente em instantes.',
    );

  async function create(pkg: NewPackage) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Package>>('/api/v1/packages', { method: 'POST', body: JSON.stringify(toWireValue(pkg)) }),
    );
    if (!res) return false;
    packages.value.push(parseValue(res.data));
    return true;
  }

  async function update(id: number, patch: PackagePatch) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Package>>(`/api/v1/packages/${id}`, { method: 'PATCH', body: JSON.stringify(toWireValue(patch)) }),
    );
    if (!res) return false;
    const index = packages.value.findIndex((p) => p.id === id);
    if (index !== -1) packages.value[index] = parseValue(res.data);
    return true;
  }

  /** Atribui um plano do catálogo ao cliente (o Back cria o Pacote dele copiando o plano). Devolve o pacote, ou null. */
  async function assign(client: number, plan: number, startDate?: string) {
    const res = await assignment.run(() =>
      backApi<ApiEnvelope<Package>>('/api/v1/packages/assign', { method: 'POST', body: JSON.stringify({ client, plan, startDate }) }),
    );
    if (!res) return null;
    const assigned = parseValue(res.data);
    packages.value.push(assigned);
    return assigned;
  }

  async function remove(id: number) {
    const removed = await removal.run(() => backApi<void>(`/api/v1/packages/${id}`, { method: 'DELETE' }), id);
    if (removed !== null) packages.value = packages.value.filter((p) => p.id !== id);
  }

  return {
    packages,
    loading: list.loading,
    showLoading: list.showLoading,
    error: list.error,
    // `saving` cobre salvar e atribuir: para o formulário é a mesma coisa (algo está sendo gravado).
    saving: computed(() => save.pending.value || assignment.pending.value),
    saveError,
    removingId: removal.pendingId,
    pagination,
    load,
    loadAll,
    create,
    update,
    remove,
    assign,
  };
}
