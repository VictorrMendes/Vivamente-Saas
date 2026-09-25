<script setup lang="ts">
import { formatDate, formatTime } from '@/lib/datetime';
import type { Appointment } from '@/types/appointment';
import type { Package } from '@/types/package';

// Resumo: o que o terapeuta quer saber antes de abrir qualquer aba.
defineProps<{
  next?: Appointment;
  nextDetail: string;
  completedCount: number;
  activePackage?: Package;
}>();
defineEmits<{ assignPackage: [] }>();
</script>

<template>
  <dl class="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
    <div class="rounded-lg border border-border bg-surface p-4">
      <dt class="text-label uppercase tracking-label text-text-muted">Próxima consulta</dt>
      <dd v-if="next" class="mt-1">
        <p class="font-display text-h6 text-text">{{ formatDate(next.startsAt) }} · {{ formatTime(next.startsAt) }}</p>
        <p class="text-body-sm text-text-muted">{{ nextDetail }}</p>
      </dd>
      <dd v-else class="mt-1 text-body-sm text-text-muted">Nada agendado.</dd>
    </div>
    <div class="rounded-lg border border-border bg-surface p-4">
      <dt class="text-label uppercase tracking-label text-text-muted">Sessões realizadas</dt>
      <dd class="mt-1 font-display text-h4 text-text">{{ completedCount }}</dd>
    </div>
    <div class="rounded-lg border border-border bg-surface p-4">
      <dt class="text-label uppercase tracking-label text-text-muted">Pacote ativo</dt>
      <dd v-if="activePackage" class="mt-1">
        <p class="font-display text-h6 text-text">{{ activePackage.remainingSessions }} de {{ activePackage.totalSessions }} restantes</p>
        <p class="truncate text-body-sm text-text-muted">{{ activePackage.name }}</p>
      </dd>
      <dd v-else class="mt-1 text-body-sm text-text-muted">
        Sem pacote ativo.
        <button type="button" class="text-primary-700 hover:underline" @click="$emit('assignPackage')">Atribuir pacote</button>
      </dd>
    </div>
  </dl>
</template>
