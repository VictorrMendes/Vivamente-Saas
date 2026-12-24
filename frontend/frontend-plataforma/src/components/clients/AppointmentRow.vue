<script setup lang="ts">
import { dayParts } from '@/lib/clientProfile';
import { formatDate, formatTime } from '@/lib/datetime';
import { APPOINTMENT_STATUS_LABEL, APPOINTMENT_STATUS_VARIANT } from '@/constants/appointmentStatus';
import type { Appointment } from '@/types/appointment';
import Badge from '@/components/ui/Badge.vue';

// `showDate`: no histórico a data completa aparece na linha; nas próximas, a faixa de horário.
defineProps<{ appointment: Appointment; detail: string; showDate?: boolean }>();
</script>

<template>
  <li class="flex items-center gap-3">
    <div class="w-11 shrink-0 rounded-md bg-surface-sunken py-1 text-center leading-tight">
      <p class="font-display text-h6 text-text">{{ dayParts(appointment.startsAt).day }}</p>
      <p class="text-caption uppercase text-text-muted">{{ dayParts(appointment.startsAt).month }}</p>
    </div>
    <div class="min-w-0 flex-1">
      <p class="truncate text-body-sm font-medium text-text">{{ detail }}</p>
      <p v-if="showDate" class="text-caption text-text-muted">{{ formatDate(appointment.startsAt) }} · {{ formatTime(appointment.startsAt) }}</p>
      <p v-else class="text-caption text-text-muted">{{ formatTime(appointment.startsAt) }} – {{ formatTime(appointment.endsAt) }}</p>
    </div>
    <Badge :variant="APPOINTMENT_STATUS_VARIANT[appointment.status]" size="sm">{{ APPOINTMENT_STATUS_LABEL[appointment.status] }}</Badge>
  </li>
</template>
