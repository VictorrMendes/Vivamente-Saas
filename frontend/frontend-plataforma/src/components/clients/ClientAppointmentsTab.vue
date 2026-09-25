<script setup lang="ts">
import type { Appointment } from '@/types/appointment';
import AppointmentRow from './AppointmentRow.vue';

defineProps<{
  upcoming: Appointment[];
  history: Appointment[];
  error: string | null;
  detailOf: (appt: Appointment) => string;
}>();

const rowClass = 'py-2.5 first:pt-0 last:pb-0';
</script>

<template>
  <section class="grid grid-cols-1 gap-6 lg:grid-cols-2">
    <div class="rounded-lg border border-border bg-surface p-5">
      <h2 class="mb-4 font-display text-h6 text-text">Agendadas</h2>
      <p v-if="error" role="alert" class="rounded-md bg-error-bg px-3 py-2 text-body-sm text-error">{{ error }}</p>
      <p v-else-if="upcoming.length === 0" class="text-body-sm text-text-muted">Nenhum agendamento futuro.</p>
      <ul v-else class="divide-y divide-border">
        <AppointmentRow v-for="appt in upcoming" :key="appt.id" :class="rowClass" :appointment="appt" :detail="detailOf(appt)" />
      </ul>
    </div>

    <div class="rounded-lg border border-border bg-surface p-5">
      <h2 class="mb-4 font-display text-h6 text-text">Histórico</h2>
      <p v-if="history.length === 0" class="text-body-sm text-text-muted">Sem histórico ainda.</p>
      <ul v-else class="max-h-[32rem] divide-y divide-border overflow-y-auto">
        <AppointmentRow v-for="appt in history" :key="appt.id" :class="rowClass" :appointment="appt" :detail="detailOf(appt)" show-date />
      </ul>
    </div>
  </section>
</template>
