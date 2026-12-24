import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import type { ApiEnvelope } from '@/types/api';
import type { Client } from '@/types/client';
import type { Appointment } from '@/types/appointment';
import { useAction, useLoadState } from './useRequestState';

// O Back serializa price como string decimal (ou null), igual em Services/Packages/Payments.
function parsePrice(appt: Appointment): Appointment {
  return { ...appt, price: appt.price != null ? Number(appt.price) : undefined };
}

type ClientPatch = Partial<Pick<Client, 'name' | 'email' | 'phone' | 'birthDate' | 'document' | 'administrativeNotes'>>;

export function useClient() {
  const client = ref<Client | null>(null);
  const detail = useLoadState();

  const appointments = ref<Appointment[]>([]);
  const appointmentsList = useLoadState();

  const save = useAction('Não foi possível salvar as alterações. Tente novamente.');
  const deletion = useAction('Não foi possível excluir este cliente. Tente novamente.');

  const load = (id: number) =>
    detail.run(
      () => backApi<ApiEnvelope<Client>>(`/api/v1/clients/${id}`),
      (res) => { client.value = res.data; },
      'Não foi possível carregar este cliente. Tente novamente em instantes.',
    );

  const loadAppointments = (id: number) =>
    appointmentsList.run(
      () => fetchAllPages<Appointment>(`/api/v1/appointments?client=${id}`),
      (all) => { appointments.value = all.map(parsePrice); },
      'Não foi possível carregar os agendamentos deste cliente.',
    );

  async function update(id: number, patch: ClientPatch) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Client>>(`/api/v1/clients/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    );
    if (!res) return false;
    client.value = res.data;
    return true;
  }

  async function remove(id: number) {
    return (await deletion.run(() => backApi<void>(`/api/v1/clients/${id}`, { method: 'DELETE' }))) !== null;
  }

  return {
    client,
    loading: detail.loading,
    showLoading: detail.showLoading,
    error: detail.error,
    appointments,
    appointmentsLoading: appointmentsList.loading,
    appointmentsError: appointmentsList.error,
    saving: save.pending,
    saveError: save.error,
    deleting: deletion.pending,
    deleteError: deletion.error,
    load,
    loadAppointments,
    update,
    remove,
  };
}
