import { normalizeProfessional, type ProfessionalResponse } from '@/types/professional';
import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import type { ApiEnvelope } from '@/types/api';
import type { Professional, ProfessionalPatch } from '@/types/professional';
import type { Appointment } from '@/types/appointment';
import { useAction, useLoadState } from './useRequestState';

// O Back serializa price como string decimal (ou null), igual em Services/Packages/Payments.
function parsePrice(appt: Appointment): Appointment {
  return { ...appt, price: appt.price != null ? Number(appt.price) : undefined };
}

export function useProfessional() {
  const professional = ref<Professional | null>(null);
  const detail = useLoadState();

  const appointments = ref<Appointment[]>([]);
  const appointmentsList = useLoadState();

  const save = useAction('Não foi possível salvar as alterações. Tente novamente.');
  const deletion = useAction('Não foi possível excluir este profissional. Tente novamente.');

  const load = (id: number) =>
    detail.run(
      () => backApi<ApiEnvelope<ProfessionalResponse>>(`/api/v1/professionals/${id}`),
      (res) => { professional.value = normalizeProfessional(res.data); },
      'Não foi possível carregar este profissional. Tente novamente em instantes.',
    );

  const loadAppointments = (id: number) =>
    appointmentsList.run(
      () => fetchAllPages<Appointment>(`/api/v1/appointments?professional=${id}`),
      (all) => { appointments.value = all.map(parsePrice); },
      'Não foi possível carregar os agendamentos deste profissional.',
    );

  async function update(id: number, patch: ProfessionalPatch) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<ProfessionalResponse>>(`/api/v1/professionals/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    );
    if (!res) return false;
    professional.value = normalizeProfessional(res.data);
    return true;
  }

  async function remove(id: number) {
    return (await deletion.run(() => backApi<void>(`/api/v1/professionals/${id}`, { method: 'DELETE' }))) !== null;
  }

  return {
    professional,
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
