import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import type { ApiEnvelope } from '@/types/api';
import type { Lead, LeadStatus } from '@/types/lead';
import { useAction, useLoadState } from './useRequestState';

export function useLead() {
  const lead = ref<Lead | null>(null);
  const detail = useLoadState();
  const statusChange = useAction('Não foi possível atualizar o status. Tente novamente.');
  const conversion = useAction('Não foi possível converter este lead em cliente. Tente novamente.');
  const deletion = useAction('Não foi possível excluir este lead. Tente novamente.');

  const load = (id: number) =>
    detail.run(
      () => backApi<ApiEnvelope<Lead>>(`/api/v1/leads/${id}`),
      (res) => { lead.value = res.data; },
      'Não foi possível carregar este lead. Tente novamente em instantes.',
    );

  async function updateStatus(id: number, status: LeadStatus) {
    const changed = await statusChange.run(() =>
      backApi<void>(`/api/v1/leads/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    );
    if (changed !== null && lead.value) lead.value.status = status;
  }

  /** Devolve o id do cliente criado, ou null se não conseguiu converter. */
  async function convert(id: number) {
    // POST /leads/{id}/convert devolve o Client recém-criado (não um { clientId }).
    const res = await conversion.run(() => backApi<ApiEnvelope<{ id: number }>>(`/api/v1/leads/${id}/convert`, { method: 'POST' }));
    if (!res) return null;
    if (lead.value) lead.value.status = 'CONVERTED';
    return res.data.id;
  }

  async function remove(id: number) {
    return (await deletion.run(() => backApi<void>(`/api/v1/leads/${id}`, { method: 'DELETE' }))) !== null;
  }

  return {
    lead,
    loading: detail.loading,
    showLoading: detail.showLoading,
    error: detail.error,
    statusSaving: statusChange.pending,
    statusError: statusChange.error,
    converting: conversion.pending,
    convertError: conversion.error,
    deleting: deletion.pending,
    deleteError: deletion.error,
    load,
    updateStatus,
    convert,
    remove,
  };
}
