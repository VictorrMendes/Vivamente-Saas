import { computed, type Ref } from 'vue';
import { APPOINTMENT_MODALITY_LABEL } from '@/constants/appointmentModality';
import type { Appointment } from '@/types/appointment';
import type { Service } from '@/types/service';

/** Texto curto que descreve a consulta: o nome do serviço, senão a modalidade. */
export function useAppointmentDetail(services: Ref<Service[]>) {
  const serviceNames = computed(() => new Map(services.value.map((s) => [s.id, s.name])));
  return (appt: Appointment) => {
    if (appt.service) return serviceNames.value.get(appt.service) ?? String(appt.service);
    return appt.modality ? APPOINTMENT_MODALITY_LABEL[appt.modality] : 'Sem detalhes';
  };
}
