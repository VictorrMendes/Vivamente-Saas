import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import type { Appointment } from '@/types/appointment';
import { useClientTimeline } from './useClientTimeline';

const NOW = new Date('2026-09-24T12:00:00Z').getTime();
const appt = (id: number, startsAt: string, status: Appointment['status']) =>
  ({ id, client: 1, startsAt, endsAt: startsAt, status }) as Appointment;

describe('useClientTimeline', () => {
  const timeline = () => useClientTimeline(ref([
    appt(1, '2026-09-30T13:00:00Z', 'CONFIRMED'),
    appt(2, '2026-09-26T13:00:00Z', 'PENDING'),
    appt(3, '2026-09-28T13:00:00Z', 'CANCELLED'), // futura, mas cancelada
    appt(4, '2026-09-20T13:00:00Z', 'COMPLETED'),
    appt(5, '2026-09-10T13:00:00Z', 'COMPLETED'),
    appt(6, '2026-09-15T13:00:00Z', 'NO_SHOW'),
  ]), NOW);

  it('próximas: só futuras não canceladas, da mais próxima para a mais distante', () => {
    const { upcoming, next } = timeline();
    expect(upcoming.value.map((a) => a.id)).toEqual([2, 1]);
    expect(next.value?.id).toBe(2);
  });

  it('histórico: cancelada futura primeiro, depois as passadas da mais recente para a mais antiga', () => {
    expect(timeline().history.value.map((a) => a.id)).toEqual([3, 4, 6, 5]);
  });

  it('sessões realizadas contam só as concluídas (falta não é sessão realizada)', () => {
    expect(timeline().completedCount.value).toBe(2);
  });

  it('sem consultas: nada próximo', () => {
    const { upcoming, next, history, completedCount } = useClientTimeline(ref([]), NOW);
    expect([upcoming.value, next.value, history.value, completedCount.value]).toEqual([[], undefined, [], 0]);
  });
});
