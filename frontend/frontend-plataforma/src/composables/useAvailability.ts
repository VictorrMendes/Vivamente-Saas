import { computed, ref } from 'vue';
import { backApi } from '@/services/api/client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import type { ApiEnvelope } from '@/types/api';
import type { AvailabilitySlot, NewAvailabilitySlot } from '@/types/availability';
import { useAction, useLoadState } from './useRequestState';

export function useAvailability() {
  const slots = ref<AvailabilitySlot[]>([]);
  const list = useLoadState();
  // Criar, remover e bloquear mostram o erro no mesmo lugar; remover e bloquear marcam o horário em andamento.
  const saveError = ref<string | null>(null);
  const save = useAction('Não foi possível salvar o horário. Tente novamente.', saveError);
  const removal = useAction('Não foi possível remover o horário. Tente novamente.', saveError);
  const blocking = useAction('Não foi possível atualizar o horário. Tente novamente.', saveError);

  const load = () =>
    list.run(
      () => fetchAllPages<AvailabilitySlot>('/api/v1/availability'),
      (all) => { slots.value = all; },
      'Não foi possível carregar a disponibilidade. Tente novamente em instantes.',
    );

  async function create(slot: NewAvailabilitySlot) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<AvailabilitySlot>>('/api/v1/availability', { method: 'POST', body: JSON.stringify(slot) }),
    );
    if (!res) return false;
    slots.value.push(res.data);
    return true;
  }

  async function remove(id: number) {
    const removed = await removal.run(() => backApi<void>(`/api/v1/availability/${id}`, { method: 'DELETE' }), id);
    if (removed !== null) slots.value = slots.value.filter((slot) => slot.id !== id);
  }

  async function toggleBlock(id: number, isBlocked: boolean) {
    const res = await blocking.run(
      () => backApi<ApiEnvelope<AvailabilitySlot>>(`/api/v1/availability/${id}`, { method: 'PATCH', body: JSON.stringify({ isBlocked }) }),
      id,
    );
    const slot = res && slots.value.find((s) => s.id === id);
    if (slot) slot.isBlocked = res.data.isBlocked;
  }

  return {
    slots,
    loading: list.loading,
    showLoading: list.showLoading,
    error: list.error,
    saving: save.pending,
    saveError,
    // O botão de um horário fica ocupado tanto ao remover quanto ao bloquear.
    removingId: computed(() => removal.pendingId.value ?? blocking.pendingId.value),
    load,
    create,
    remove,
    toggleBlock,
  };
}
