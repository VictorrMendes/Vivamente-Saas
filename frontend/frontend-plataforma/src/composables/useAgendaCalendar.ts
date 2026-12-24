import { computed, reactive, ref, type Ref } from 'vue';
import { toDateOnly } from '@/lib/datetime';
import type { Appointment } from '@/types/appointment';

/**
 * Estado do calendário da Agenda: dia selecionado, mês exibido, pontos nos dias com consulta
 * e as consultas do dia. `onMonthChange` é chamado quando o usuário navega para outro mês.
 */
export function useAgendaCalendar(appointments: Ref<Appointment[]>, onMonthChange: () => void) {
  const today = new Date();
  const selectedDate = ref(toDateOnly(today));
  const displayedMonth = reactive({ year: today.getFullYear(), month: today.getMonth() + 1 });

  const byDate = computed(() => {
    const map = new Map<string, Appointment[]>();
    for (const appt of appointments.value) {
      const key = toDateOnly(new Date(appt.startsAt));
      map.set(key, [...(map.get(key) ?? []), appt]);
    }
    return map;
  });

  const dayOf = (dateKey: string) => new Date(`${dateKey}T00:00:00`);
  const attributes = computed(() => {
    const todayKey = toDateOnly(today);
    return [
      ...Array.from(byDate.value.keys()).map((dateKey) => ({ key: dateKey, dates: [dayOf(dateKey)], dot: true })),
      { key: 'today', dates: [dayOf(todayKey)], highlight: { fillMode: 'solid' as const } },
      ...(selectedDate.value === todayKey
        ? []
        : [{ key: 'selected', dates: [dayOf(selectedDate.value)], highlight: { fillMode: 'light' as const } }]),
    ];
  });

  const selectedDayAppointments = computed(() =>
    [...(byDate.value.get(selectedDate.value) ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  );

  function onDayClick(day: { id: string }) {
    selectedDate.value = day.id;
  }

  // v-calendar avisa a cada navegação; só recarrega se o mês realmente mudou.
  function onPagesUpdate(pages: { year: number; month: number }[]) {
    const page = pages[0];
    if (!page || (page.year === displayedMonth.year && page.month === displayedMonth.month)) return;
    displayedMonth.year = page.year;
    displayedMonth.month = page.month;
    onMonthChange();
  }

  return { selectedDate, displayedMonth, attributes, selectedDayAppointments, onDayClick, onPagesUpdate };
}
