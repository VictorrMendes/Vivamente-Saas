<script setup lang="ts">
import { formatTime } from '@/lib/datetime';
import type { Appointment } from '@/types/appointment';
import type { UserRole } from '@/types/auth';
import { APPOINTMENT_TONE } from '@/constants/appointmentStatus';
import AppointmentActions from './AppointmentActions.vue';

// Os eventos de AppointmentActions (edit, confirm, cancel...) não são declarados aqui:
// $attrs os repassa direto, então quem usa este item escuta o que precisar.
defineOptions({ inheritAttrs: false });
defineProps<{ appointment: Appointment; clientName: string; detail: string; role: UserRole | null; busy: boolean }>();
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border-l-4 px-4 py-3" :class="APPOINTMENT_TONE[appointment.status].card">
    <p class="w-12 shrink-0 tabular-nums">
      <span class="block font-semibold text-text">{{ formatTime(appointment.startsAt) }}</span>
      <span class="block text-caption text-text-muted">{{ formatTime(appointment.endsAt) }}</span>
    </p>
    <div class="min-w-[10rem] flex-1">
      <p class="truncate font-medium text-text" :class="appointment.status === 'CANCELLED' || appointment.status === 'DECLINED' ? 'line-through' : ''">{{ clientName }}</p>
      <p class="text-caption text-text-muted">{{ detail }}</p>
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
