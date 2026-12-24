<script setup lang="ts">
import { computed } from 'vue';
import { formatTime, toDateOnly } from '@/lib/datetime';
import { APPOINTMENT_LEGEND, APPOINTMENT_STATUS_LABEL, APPOINTMENT_TONE } from '@/constants/appointmentStatus';
import type { Appointment } from '@/types/appointment';
import { ChevronLeft, ChevronRight } from '@lucide/vue';

const props = defineProps<{
  /** Segunda-feira da semana exibida. */
  weekStart: Date;
  appointments: Appointment[];
  clientName: (id: number) => string;
  detailOf: (appointment: Appointment) => string;
  /** Os atendimentos da semana ainda não chegaram (ou a busca falhou): um dia vazio não quer dizer livre. */
  pending?: boolean;
}>();
const emit = defineEmits<{ 'update:weekStart': [date: Date]; select: [appointment: Appointment] }>();

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const dayMonth = (date: Date) => date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

const now = new Date();
const today = toDateOnly(now);
const thisWeek = addDays(now, -((now.getDay() + 6) % 7));
const days = computed(() =>
  ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((name, index) => {
    const date = addDays(props.weekStart, index);
    const key = toDateOnly(date);
    return {
      key,
      name,
      number: date.getDate(),
      isToday: key === today,
      items: props.appointments
        .filter((a) => toDateOnly(new Date(a.startsAt)) === key)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    };
  }),
);
const legend = computed(() => {
  const shown = days.value.flatMap((day) => day.items);
  return APPOINTMENT_LEGEND.map((entry) => ({ ...entry, total: shown.filter((a) => entry.statuses.includes(a.status)).length }));
});
</script>

<template>
  <section aria-label="Agenda da semana" class="overflow-hidden rounded-lg border border-border bg-surface">
    <header class="flex flex-wrap items-center justify-between gap-4 border-b border-border px-4 py-4">
      <div>
        <h2 class="font-display text-h5 text-text">Sua semana</h2>
        <p class="text-caption text-text-muted">{{ dayMonth(weekStart) }} a {{ dayMonth(addDays(weekStart, 6)) }}</p>
      </div>
      <ul class="flex flex-wrap gap-4">
        <li v-for="entry in legend" :key="entry.label" class="flex items-center gap-2 text-caption text-text-muted">
          <span class="h-2 w-2 rounded-pill" :class="entry.dot" aria-hidden="true" />
          {{ entry.label }} <strong class="font-medium tabular-nums text-text">{{ entry.total }}</strong>
        </li>
      </ul>
      <div class="flex items-center rounded-md border border-border">
        <button type="button" aria-label="Semana anterior" class="flex h-10 w-10 items-center justify-center text-text-muted hover:bg-surface-sunken hover:text-text" @click="emit('update:weekStart', addDays(weekStart, -7))">
          <ChevronLeft :size="18" aria-hidden="true" />
        </button>
        <button type="button" class="h-10 border-x border-border px-4 text-body-sm font-medium text-text hover:bg-surface-sunken" @click="emit('update:weekStart', thisWeek)">Hoje</button>
        <button type="button" aria-label="Próxima semana" class="flex h-10 w-10 items-center justify-center text-text-muted hover:bg-surface-sunken hover:text-text" @click="emit('update:weekStart', addDays(weekStart, 7))">
          <ChevronRight :size="18" aria-hidden="true" />
        </button>
      </div>
    </header>

    <div class="grid grid-cols-1 divide-y divide-border lg:grid-cols-7 lg:divide-x lg:divide-y-0">
      <section v-for="day in days" :key="day.key" :data-day="day.key" class="min-w-0 p-2 lg:min-h-64" :class="day.isToday ? 'bg-background' : ''">
        <h3 class="flex items-center gap-2 px-1 py-1" :aria-current="day.isToday ? 'date' : undefined">
          <span
            class="flex h-8 w-8 items-center justify-center rounded-pill font-display text-h5 tabular-nums"
            :class="day.isToday ? 'bg-primary-700 text-text-inverse' : 'text-text'"
          >{{ day.number }}</span>
          <span class="text-label uppercase tracking-label" :class="day.isToday ? 'font-semibold text-primary-700' : 'text-text-muted'">{{ day.name }}</span>
        </h3>
        <p v-if="day.items.length === 0" class="px-2 py-2 text-caption text-text-muted">{{ pending ? '—' : 'Livre' }}</p>
        <ul v-else class="mt-2 space-y-2">
          <li v-for="appt in day.items" :key="appt.id">
            <button
              type="button"
              class="block w-full rounded-md border-l-4 px-2 py-2 text-left transition hover:-translate-y-px hover:shadow-md motion-reduce:transform-none"
              :class="APPOINTMENT_TONE[appt.status].card"
              :title="`${clientName(appt.client)} · ${detailOf(appt)}`"
              @click="emit('select', appt)"
            >
              <span class="block text-body-sm font-semibold tabular-nums text-text">{{ formatTime(appt.startsAt) }}</span>
              <span class="block truncate text-body-sm text-text" :class="appt.status === 'CANCELLED' || appt.status === 'DECLINED' ? 'line-through' : ''">{{ clientName(appt.client) }}</span>
              <span class="mt-1 flex items-center gap-1 text-caption text-text-muted">
                <span class="h-2 w-2 shrink-0 rounded-pill" :class="APPOINTMENT_TONE[appt.status].dot" aria-hidden="true" />
                {{ APPOINTMENT_STATUS_LABEL[appt.status] }}
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>
