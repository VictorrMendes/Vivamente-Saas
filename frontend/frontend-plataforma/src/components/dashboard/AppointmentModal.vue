<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import { useAppointments } from '@/composables/useAppointments';
import { useConfirmationInvite } from '@/composables/useConfirmationInvite';
import { useToast } from '@/composables/useToast';
import { useAuthStore } from '@/stores/auth';
import { CalendarX2, ChevronRight, Play, Send, X } from '@lucide/vue';
import { formatTime } from '@/lib/datetime';
import { APPOINTMENT_STATUS_LABEL, APPOINTMENT_TONE } from '@/constants/appointmentStatus';
import type { Appointment } from '@/types/appointment';
import ConfirmationInviteBanner from '@/components/calendar/ConfirmationInviteBanner.vue';

const props = defineProps<{ appointment: Appointment; clientName: string; detail: string }>();
const emit = defineEmits<{ close: []; changed: [] }>();

const router = useRouter();
const auth = useAuthStore();
const toast = useToast();
const { updateStatus, actionError, pendingActionId } = useAppointments();
const { requestingId, invite, resendTarget, ask, confirmResend } = useConfirmationInvite();
watch(actionError, (message) => { if (message) toast.error(message); });
watch(invite, (value) => { if (value) emit('changed'); });

// Mesmas regras que o Back aplica em cada ação.
const canRequest = computed(() => props.appointment.status === 'PENDING' && Date.parse(props.appointment.startsAt) > Date.now());
const canStart = computed(() => auth.role === 'THERAPIST' && ['CONFIRMED', 'IN_PROGRESS'].includes(props.appointment.status));
const canCancel = computed(() => ['PENDING', 'CONFIRMED'].includes(props.appointment.status));
const busy = computed(() => pendingActionId.value !== null || requestingId.value !== null);
const confirmingCancel = ref(false);

const day = computed(() => new Date(props.appointment.startsAt).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
const initials = computed(() => props.clientName.split(' ').filter(Boolean).map((part) => part[0]).slice(0, 2).join('').toUpperCase());
// A ação principal é o próximo passo do atendimento; as outras continuam visíveis, com o motivo quando indisponíveis.
const actions = computed(() => [
  {
    key: 'request',
    icon: Send,
    enabled: canRequest.value && invite.value === null,
    title: resendTarget.value ? 'Gerar novo link' : 'Solicitar confirmação',
    hint: resendTarget.value
      ? 'Já existe um link enviado. O anterior deixa de valer.'
      : canRequest.value ? 'Gera o link para enviar pelo WhatsApp' : 'Só para consultas pendentes e futuras',
    run: () => (resendTarget.value ? confirmResend() : ask(props.appointment)),
  },
  {
    key: 'start',
    icon: Play,
    enabled: canStart.value,
    title: props.appointment.status === 'IN_PROGRESS' ? 'Retomar consulta' : 'Iniciar consulta',
    hint: canStart.value ? 'Abre o atendimento e o prontuário' : 'Disponível depois da confirmação',
    run: start,
  },
]);
async function start() {
  const { id, status } = props.appointment;
  if (status === 'IN_PROGRESS' || await updateStatus(id, 'start')) router.push(`/consultas/${id}`);
}

async function cancel() {
  if (!confirmingCancel.value) {
    confirmingCancel.value = true;
    return;
  }
  if (!await updateStatus(props.appointment.id, 'cancel')) return;
  toast.success('Consulta cancelada.');
  emit('changed');
  emit('close');
}
</script>

<template>
  <DialogRoot open @update:open="(open) => { if (!open) emit('close'); }">
    <DialogPortal>
      <DialogOverlay class="fade fixed inset-0 z-40 bg-[rgba(13,37,30,0.55)]" />
      <DialogContent class="rise fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-surface shadow-lg focus:outline-none">
        <div class="border-b border-border px-6 pb-4 pt-6">
          <div class="flex items-start gap-4">
            <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-pill bg-primary-700 font-display text-h5 text-text-inverse" aria-hidden="true">{{ initials }}</span>
            <div class="min-w-0 flex-1">
              <DialogTitle class="font-display text-h4 text-text">{{ clientName }}</DialogTitle>
              <p class="flex items-center gap-2 text-body-sm text-text-muted">
                <span class="h-2 w-2 rounded-pill" :class="APPOINTMENT_TONE[appointment.status].dot" aria-hidden="true" />
                {{ APPOINTMENT_STATUS_LABEL[appointment.status] }}
              </p>
            </div>
            <button type="button" aria-label="Fechar" class="-mr-2 -mt-2 flex h-10 w-10 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text" @click="emit('close')">
              <X :size="18" aria-hidden="true" />
            </button>
          </div>
          <DialogDescription class="mt-4">
            <span class="block font-display text-h3 tabular-nums text-text">{{ formatTime(appointment.startsAt) }} – {{ formatTime(appointment.endsAt) }}</span>
            <span class="block text-body-sm text-text-muted first-letter:uppercase">{{ day }} · {{ detail }}</span>
          </DialogDescription>
        </div>

        <div class="space-y-2 px-4 py-4">
          <ConfirmationInviteBanner v-if="invite" v-bind="invite" @close="invite = null" />

          <button
            v-for="action in actions"
            :key="action.key"
            type="button"
            :data-action="action.key"
            :disabled="!action.enabled || busy"
            class="flex w-full items-center gap-3 rounded-md px-3 py-3 text-left transition-colors disabled:cursor-not-allowed"
            :class="action.enabled ? 'bg-primary-700 text-text-inverse hover:opacity-90' : 'text-text-muted'"
            @click="action.run"
          >
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill" :class="action.enabled ? 'bg-primary-600' : 'bg-surface-sunken'">
              <component :is="action.icon" :size="18" aria-hidden="true" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-body-sm font-semibold">{{ action.title }}</span>
              <span class="block text-caption" :class="action.enabled ? 'text-text-inverse' : ''">{{ action.hint }}</span>
            </span>
            <ChevronRight v-if="action.enabled" :size="18" aria-hidden="true" />
          </button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4 text-body-sm">
          <template v-if="confirmingCancel">
            <p class="w-full text-text">Cancelar esta consulta? O horário fica livre e o link de confirmação deixa de valer.</p>
            <button type="button" class="font-medium text-text-muted hover:text-text" @click="confirmingCancel = false">Manter consulta</button>
            <button type="button" data-action="confirm-cancel" :disabled="busy" class="h-10 rounded-md bg-error px-4 font-semibold text-surface hover:opacity-90" @click="cancel">Confirmar cancelamento</button>
          </template>
          <template v-else>
            <button v-if="canCancel" type="button" data-action="cancel" :disabled="busy" class="flex items-center gap-2 font-medium text-error hover:underline" @click="cancel">
              <CalendarX2 :size="16" aria-hidden="true" /> Cancelar consulta
            </button>
            <RouterLink :to="`/clientes/${appointment.client}`" class="ml-auto font-medium text-primary-700 hover:underline">Ver paciente →</RouterLink>
          </template>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .fade { animation: fade 160ms ease-out; }
  .rise { animation: rise 200ms cubic-bezier(0.2, 0.8, 0.2, 1); }
}
@keyframes fade { from { opacity: 0; } }
@keyframes rise { from { opacity: 0; margin-top: 12px; } }
</style>
