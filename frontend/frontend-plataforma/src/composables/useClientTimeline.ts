import { computed, type Ref } from 'vue';
import type { Appointment } from '@/types/appointment';

const RELEASED = ['CANCELLED', 'DECLINED'];

/**
 * O que as consultas de um cliente significam para a ficha dele:
 *   upcoming    as que ainda vão acontecer (sem contar cancelada ou recusada), da mais próxima para a mais distante;
 *   history     o resto, cancelada ou recusada no futuro primeiro e depois as passadas, da mais recente para a mais antiga;
 *   next        a próxima consulta;
 *   completedCount  quantas sessões já foram realizadas.
 */
export function useClientTimeline(appointments: Ref<Appointment[]>, now = Date.now()) {
  const startsAt = (appt: Appointment) => new Date(appt.startsAt).getTime();
  const ascending = (a: Appointment, b: Appointment) => a.startsAt.localeCompare(b.startsAt);
  const descending = (a: Appointment, b: Appointment) => b.startsAt.localeCompare(a.startsAt);

  const upcoming = computed(() =>
    appointments.value.filter((a) => startsAt(a) >= now && !RELEASED.includes(a.status)).sort(ascending),
  );
  const history = computed(() => {
    const releasedAhead = appointments.value.filter((a) => startsAt(a) >= now && RELEASED.includes(a.status)).sort(ascending);
    const past = appointments.value.filter((a) => startsAt(a) < now).sort(descending);
    return [...releasedAhead, ...past];
  });
  const next = computed(() => upcoming.value[0]);
  const completedCount = computed(() => appointments.value.filter((a) => a.status === 'COMPLETED').length);

  return { upcoming, history, next, completedCount };
}
