<script setup lang="ts">
import { formatCurrency } from '@/lib/currency';
import { formatTime } from '@/lib/datetime';
import type { Appointment } from '@/types/appointment';
import type { UserRole } from '@/types/auth';
import AppointmentActions from './AppointmentActions.vue';

// Os eventos de AppointmentActions (edit, confirm, cancel...) não são declarados aqui:
// $attrs os repassa direto, então quem usa este item escuta o que precisar.
defineOptions({ inheritAttrs: false });
defineProps<{ appointment: Appointment; clientName: string; detail: string; role: UserRole | null; busy: boolean }>();
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <p class="text-body-sm font-medium text-text">{{ clientName }} — {{ detail }}</p>
      <p class="text-caption text-text-muted">
        {{ formatTime(appointment.startsAt) }} – {{ formatTime(appointment.endsAt) }}
        <template v-if="appointment.price != null"> · {{ formatCurrency(appointment.price) }}</template>
      </p>
      <div class="mt-1 flex gap-3 text-caption">
        <RouterLink :to="`/clientes/${appointment.client}`" class="text-primary-700 hover:underline">Ver cliente</RouterLink>
        <RouterLink v-if="role === 'THERAPIST'" :to="`/clientes/${appointment.client}#prontuario`" class="text-primary-700 hover:underline">
          Abrir prontuário
        </RouterLink>
      </div>
    </div>

    <AppointmentActions v-bind="$attrs" :appointment="appointment" :role="role" :busy="busy" />
  </div>
</template>
