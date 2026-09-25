<script setup lang="ts">
import type { Appointment } from '@/types/appointment';
import AppointmentRow from './AppointmentRow.vue';

const PREVIEW_LIMIT = 4;

defineProps<{
  upcoming: Appointment[];
  hasAppointments: boolean;
  error: string | null;
  detailOf: (appt: Appointment) => string;
}>();
defineEmits<{ viewAll: [] }>();
</script>

<template>
  <div class="rounded-lg border border-border bg-surface p-5">
    <div class="mb-4 flex items-center justify-between">
      <h2 class="font-display text-h6 text-text">Próximas consultas</h2>
      <button v-if="hasAppointments" type="button" class="text-body-sm text-primary-700 hover:underline" @click="$emit('viewAll')">Ver todas</button>
    </div>
    <p v-if="error" role="alert" class="rounded-md bg-error-bg px-3 py-2 text-body-sm text-error">{{ error }}</p>
    <p v-else-if="upcoming.length === 0" class="text-body-sm text-text-muted">Nenhuma consulta futura.</p>
    <ul v-else class="space-y-2">
      <AppointmentRow v-for="appt in upcoming.slice(0, PREVIEW_LIMIT)" :key="appt.id" :appointment="appt" :detail="detailOf(appt)" />
    </ul>
  </div>
</template>
