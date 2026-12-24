<script setup lang="ts">
import type { Appointment } from '@/types/appointment';
import type { UserRole } from '@/types/auth';
import { MoreHorizontal } from '@lucide/vue';
import { APPOINTMENT_STATUS_LABEL, APPOINTMENT_TONE } from '@/constants/appointmentStatus';
import Button from '@/components/ui/Button.vue';
const props = defineProps<{ appointment: Appointment; role: UserRole | null; busy?: boolean }>();
const emit = defineEmits<{ edit: []; start: []; confirm: []; cancel: []; reopen: []; noShow: []; requestConfirmation: [] }>();
// Falta só depois do horário da consulta e só se o paciente confirmou (consome a sessão do pacote).
const canMarkNoShow = () => props.appointment.status === 'CONFIRMED' && Date.parse(props.appointment.startsAt) <= Date.now();
function closeMenu(event: Event) {
  (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open');
}
</script>
<template>
  <div class="flex flex-wrap items-center gap-2">
    <span class="mr-2 flex items-center gap-2 text-caption text-text-muted">
      <span class="h-2 w-2 rounded-pill" :class="APPOINTMENT_TONE[appointment.status].dot" aria-hidden="true" />
      {{ APPOINTMENT_STATUS_LABEL[appointment.status] }}
    </span>
    <Button v-if="['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'NO_SHOW'].includes(appointment.status)" size="sm" variant="ghost" :disabled="busy" @click="emit('edit')">Editar</Button>
    <Button v-if="role === 'THERAPIST' && ['CONFIRMED', 'IN_PROGRESS'].includes(appointment.status)"
      size="sm" :loading="busy" :disabled="busy" @click="emit('start')">
      {{ appointment.status === 'IN_PROGRESS' ? 'Retomar consulta' : 'Iniciar consulta' }}
    </Button>
    <details v-if="['PENDING', 'CONFIRMED', 'CANCELLED', 'DECLINED', 'NO_SHOW'].includes(appointment.status)" class="relative">
      <summary class="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken" aria-label="Ações da consulta">
        <MoreHorizontal :size="18" aria-hidden="true" />
      </summary>
      <div class="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-border bg-surface p-2 shadow-lg">
        <button v-if="appointment.status === 'PENDING'" type="button" :disabled="busy"
          class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken"
          @click="emit('requestConfirmation'); closeMenu($event)">Solicitar confirmação</button>
        <button v-if="appointment.status === 'PENDING'" type="button" :disabled="busy"
          class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken"
          @click="emit('confirm'); closeMenu($event)">Registrar confirmação manual</button>
        <!-- O paciente pode mudar de ideia: confirmada volta a pendente; cancelada/recusada é reaberta. -->
        <button v-if="['CONFIRMED', 'CANCELLED', 'DECLINED'].includes(appointment.status)" type="button" :disabled="busy"
          class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken"
          @click="emit('reopen'); closeMenu($event)">{{ appointment.status === 'CONFIRMED' ? 'Voltar para pendente' : 'Reabrir como pendente' }}</button>
        <button v-if="['CANCELLED', 'DECLINED'].includes(appointment.status)" type="button" :disabled="busy"
          class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken"
          @click="emit('confirm'); closeMenu($event)">Reabrir como confirmada</button>
        <button v-if="canMarkNoShow()" type="button" :disabled="busy"
          class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken"
          @click="emit('noShow'); closeMenu($event)">Marcar falta</button>
        <button v-if="appointment.status === 'NO_SHOW'" type="button" :disabled="busy"
          class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken"
          @click="emit('confirm'); closeMenu($event)">Desfazer falta</button>
        <button v-if="['PENDING', 'CONFIRMED'].includes(appointment.status)" type="button" :disabled="busy"
          class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-error hover:bg-surface-sunken"
          @click="emit('cancel'); closeMenu($event)">Cancelar consulta</button>
      </div>
    </details>
  </div>
</template>
