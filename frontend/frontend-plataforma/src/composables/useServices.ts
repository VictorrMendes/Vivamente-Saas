import { computed, ref } from 'vue';
import { backApi } from '@/services/api/client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import type { ApiEnvelope } from '@/types/api';
import type { NewService, Service } from '@/types/service';
import { useAction, useLoadState } from './useRequestState';

// O Back serializa `price` como string decimal ("150.00") — convertemos pra
// number na entrada e de volta pra string só na saída, pro resto do app
// (inputs numéricos, formatCurrency) trabalhar normal.
function parsePrice(service: Service): Service {
  return { ...service, price: Number(service.price) };
}

function toWirePrice(service: NewService) {
  return { ...service, price: service.price.toFixed(2) };
}

export function useServices() {
  const services = ref<Service[]>([]);
  const list = useLoadState();
  const saveError = ref<string | null>(null);
  const save = useAction('Não foi possível salvar o serviço. Tente novamente.', saveError);
  const removal = useAction('Não foi possível excluir o serviço. Tente novamente.', saveError);

  const load = () =>
    list.run(
      () => fetchAllPages<Service>('/api/v1/services'),
      (all) => { services.value = all.map(parsePrice); },
      'Não foi possível carregar os serviços. Tente novamente em instantes.',
    );

  // Nome para exibir; '' se ainda não carregou ou falhou. Serviço excluído chega como null no pacote
  // (SET_NULL no Back), então "não achei" nunca significa "removido".
  const serviceName = computed(() => {
    const map = new Map(services.value.map((s) => [s.id, s.name]));
    return (id: number) => map.get(id) ?? '';
  });

  async function create(service: NewService) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Service>>('/api/v1/services', { method: 'POST', body: JSON.stringify(toWirePrice(service)) }),
    );
    if (!res) return false;
    services.value.push(parsePrice(res.data));
    return true;
  }

  async function update(id: number, patch: NewService) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Service>>(`/api/v1/services/${id}`, { method: 'PATCH', body: JSON.stringify(toWirePrice(patch)) }),
    );
    if (!res) return false;
    const index = services.value.findIndex((s) => s.id === id);
    if (index !== -1) services.value[index] = parsePrice(res.data);
    return true;
  }

  async function remove(id: number) {
    const removed = await removal.run(() => backApi<void>(`/api/v1/services/${id}`, { method: 'DELETE' }), id);
    if (removed !== null) services.value = services.value.filter((s) => s.id !== id);
  }

  return {
    services,
    serviceName,
    loading: list.loading,
    showLoading: list.showLoading,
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
