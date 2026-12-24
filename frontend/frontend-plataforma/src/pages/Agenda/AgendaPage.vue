<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Calendar } from 'v-calendar';
import 'v-calendar/style.css';
import { useAgendaCalendar } from '@/composables/useAgendaCalendar';
import { useAppointmentDetail } from '@/composables/useAppointmentDetail';
import { useAppointments } from '@/composables/useAppointments';
import { useClientOptions } from '@/composables/useClientOptions';
import { useConfirmationInvite } from '@/composables/useConfirmationInvite';
import { usePackages } from '@/composables/usePackages';
import { usePackagePlans } from '@/composables/usePackagePlans';
import { useProfessionalOptions } from '@/composables/useProfessionalOptions';
import { useServices } from '@/composables/useServices';
import { useTheme } from '@/composables/useTheme';
import { useToast } from '@/composables/useToast';
import { useAuthStore } from '@/stores/auth';
import { APPOINTMENT_LEGEND } from '@/constants/appointmentStatus';
import { toDateOnly } from '@/lib/datetime';
import type { Appointment, AppointmentAction, AppointmentStatus, NewAppointment } from '@/types/appointment';
import AgendaFilters from '@/components/calendar/AgendaFilters.vue';
import AppointmentItem from '@/components/calendar/AppointmentItem.vue';
import AvailabilitySection from '@/components/calendar/AvailabilitySection.vue';
import ConfirmationInviteBanner from '@/components/calendar/ConfirmationInviteBanner.vue';
import AppointmentForm from '@/components/forms/AppointmentForm.vue';
import Button from '@/components/ui/Button.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Skeleton from '@/components/ui/Skeleton.vue';

const REFRESH_MS = 30_000;

const auth = useAuthStore();
const toast = useToast();
const route = useRoute();
const router = useRouter();
const { isDark } = useTheme();
const { appointments, showLoading, error, actionError, pendingActionId, saving, saveError, load, updateStatus, create, update } =
  useAppointments();
const { services, load: loadServices } = useServices();
const { packages, loadAll: loadPackages, assign: assignPlan, saving: assigning, saveError: assignError } = usePackages();
const { plans, load: loadPlans } = usePackagePlans();
const { clients, clientName, load: loadClients } = useClientOptions();
const { professionals, load: loadProfessionals } = useProfessionalOptions();
const { requestingId, invite, resendTarget, ask: askConfirmation, confirmResend } = useConfirmationInvite();
const detailOf = useAppointmentDetail(services);

// --- Filtros e calendário ---
// status/client são suportados pelo filterset_fields real do Back e vão na requisição; serviço filtra no front.
const filterStatus = ref<AppointmentStatus | ''>('');
const filterClient = ref<number | ''>('');
const filterService = ref<number | ''>('');
const filteredAppointments = computed(() =>
  appointments.value.filter((a) => !filterService.value || a.service === filterService.value),
);

const calendar = useAgendaCalendar(filteredAppointments, reload);
const legend = computed(() =>
  APPOINTMENT_LEGEND.map((entry) => ({ ...entry, total: filteredAppointments.value.filter((a) => entry.statuses.includes(a.status)).length })),
);
const selectedDay = computed(() => {
  const date = new Date(`${calendar.selectedDate.value}T00:00:00`);
  return {
    number: date.getDate(),
    weekday: date.toLocaleDateString('pt-BR', { weekday: 'long' }),
    month: date.toLocaleDateString('pt-BR', { month: 'long' }),
    isToday: calendar.selectedDate.value === toDateOnly(new Date()),
  };
});

// A Agenda recarrega sempre que o mês exibido ou o filtro de status/cliente muda.
function reload() {
  load({
    year: calendar.displayedMonth.year,
    month: calendar.displayedMonth.month,
    status: filterStatus.value || undefined,
    client: filterClient.value || undefined,
  });
}
watch([filterStatus, filterClient], reload);

// --- Criar e editar ---
// Link "Nova consulta" a partir de um Pacote (Pacotes) ou de um Cliente chega com ?client=&package=.
// "+ Agendamento" no Dashboard chega só com ?new=1.
const presetClient = route.query.client ? Number(route.query.client) : undefined;
const presetPackage = route.query.package ? Number(route.query.package) : undefined;
const showNewForm = ref(Boolean(presetClient) || route.query.new === '1');
const editingId = ref<number | null>(null);

async function handleCreate(appt: NewAppointment, planId?: number) {
  if (planId) {
    // Pacote escolhido direto do catálogo: atribui ao cliente e já usa na consulta.
    const assigned = await assignPlan(appt.client, planId);
    if (!assigned) return;
    await loadPackages();
    appt = { ...appt, package: assigned.id };
  }
  if (!await create(appt)) return;
  toast.success(appt.recurrence ? `${appt.occurrences} consultas agendadas.` : 'Consulta agendada.');
  showNewForm.value = false;
  // A série nasce inteira no Back; a resposta traz só a 1ª consulta.
  if (appt.recurrence) reload();
}

watch(assignError, (message) => { if (message) toast.error(message); });

async function handleUpdate(id: number, appt: NewAppointment) {
  // Depois do início do atendimento o Back só aceita observações e valor.
  const status = appointments.value.find((a) => a.id === id)?.status;
  const limited = status === 'IN_PROGRESS' || status === 'COMPLETED' || status === 'NO_SHOW';
  if (!await update(id, limited ? { notes: appt.notes, price: appt.price } : appt)) return;
  toast.success('Consulta atualizada.');
  editingId.value = null;
}

// --- Mudança de status ---
// Falhas de ação e de salvar (ex.: horário já ocupado) viram toast, não texto solto na página.
watch(actionError, (message) => { if (message) toast.error(message); });
watch(saveError, (message) => { if (message) toast.error(message); });

const STATUS_CHANGED: Partial<Record<AppointmentAction, string>> = {
  confirm: 'Consulta confirmada.',
  cancel: 'Consulta cancelada.',
  reopen: 'Consulta voltou para pendente.',
  'no-show': 'Falta registrada. A sessão foi consumida.',
  complete: 'Consulta concluída.',
};
async function changeStatus(id: number, action: AppointmentAction, message = STATUS_CHANGED[action]) {
  if (await updateStatus(id, action) && message) toast.success(message);
}

function confirmAppointment(appt: Appointment) {
  changeStatus(appt.id, 'confirm', appt.status === 'NO_SHOW' ? 'Falta desfeita: a consulta voltou a confirmada.' : undefined);
}

async function startSession(appt: Appointment) {
  if (appt.status === 'IN_PROGRESS' || await updateStatus(appt.id, 'start')) router.push(`/consultas/${appt.id}`);
}

// Cancelar e registrar falta pedem confirmação (a falta consome uma sessão do pacote).
const cancelTargetId = ref<number | null>(null);
const noShowTargetId = ref<number | null>(null);
function confirmCancel() {
  if (cancelTargetId.value != null) changeStatus(cancelTargetId.value, 'cancel');
  cancelTargetId.value = null;
}
function confirmNoShow() {
  if (noShowTargetId.value != null) changeStatus(noShowTargetId.value, 'no-show');
  noShowTargetId.value = null;
}

// --- Atualização em segundo plano: traz respostas de confirmação sem atrapalhar quem está editando ---
function refreshResponses() {
  if (!document.hidden && !editingId.value && !showNewForm.value && pendingActionId.value === null) reload();
}
const refreshTimer = setInterval(refreshResponses, REFRESH_MS);

onMounted(() => {
  reload();
  loadClients();
  loadServices();
  loadPackages();
  // Só o terapeuta: o catálogo é dele, e o ADMIN veria o de todos os profissionais misturado.
  if (auth.role === 'THERAPIST') loadPlans();
  if (auth.role === 'ADMIN') loadProfessionals();
  window.addEventListener('focus', refreshResponses);
});
onUnmounted(() => {
  clearInterval(refreshTimer);
  window.removeEventListener('focus', refreshResponses);
});

// AppointmentForm recebe as mesmas listas no cadastro e na edição.
const formOptions = computed(() => ({
  role: auth.role,
  clients: clients.value,
  services: services.value,
  packages: packages.value,
  professionals: professionals.value,
  saving: saving.value || assigning.value,
}));
</script>

<template>
  <div>
    <ConfirmationInviteBanner v-if="invite" v-bind="invite" @close="invite = null" />
    <header class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-display text-h3 text-text">Agenda</h1>
      <Button variant="primary" @click="showNewForm = !showNewForm">
        {{ showNewForm ? 'Cancelar' : '+ Nova consulta' }}
      </Button>
    </header>

    <div v-if="showNewForm" class="mt-4 rounded-lg border border-border bg-surface p-4">
      <AppointmentForm
        v-bind="formOptions"
        :preset-client="presetClient"
        :preset-package="presetPackage"
        :plans="plans"
        @submit="handleCreate"
        @cancel="showNewForm = false"
      />
    </div>

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
      {{ error }}
    </p>

    <div class="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border-strong pt-4">
      <AgendaFilters v-model:status="filterStatus" v-model:client="filterClient" v-model:service="filterService" :clients="clients" :services="services" />
      <ul class="flex flex-wrap gap-4" aria-label="Totais do mês">
        <li v-for="entry in legend" :key="entry.label" class="flex items-center gap-2 text-caption text-text-muted">
          <span class="h-2 w-2 rounded-pill" :class="entry.dot" aria-hidden="true" />
          {{ entry.label }} <strong class="font-medium tabular-nums text-text">{{ entry.total }}</strong>
        </li>
      </ul>
    </div>

    <!-- Skeleton só na primeira carga: numa atualização em segundo plano (30 s, foco, troca de mês)
         desmontar o calendário o devolve ao mês atual. Erro vira aviso acima, sem sumir com a agenda. -->
    <div v-if="showLoading && appointments.length === 0" class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[auto_1fr]" aria-busy="true">
      <div class="h-80 w-full animate-pulse rounded-lg bg-surface-sunken motion-reduce:animate-none lg:w-80" aria-hidden="true" />
      <Skeleton variant="card" />
    </div>

    <section v-else aria-label="Consultas do mês" class="mt-4 grid grid-cols-1 divide-y divide-border rounded-lg border border-border bg-surface lg:grid-cols-[20rem_1fr] lg:divide-x lg:divide-y-0">
      <div class="p-2">
        <Calendar
          class="agenda-calendar"
          :attributes="calendar.attributes.value"
          :is-dark="isDark"
          expanded
          borderless
          transparent
          title-position="left"
          @dayclick="calendar.onDayClick"
          @update:pages="calendar.onPagesUpdate"
        />
      </div>

      <div class="min-w-0 p-4">
        <h2 class="flex items-center gap-3">
          <span
            class="flex h-12 w-12 shrink-0 items-center justify-center rounded-pill font-display text-h4 tabular-nums"
            :class="selectedDay.isToday ? 'bg-primary-700 text-text-inverse' : 'bg-surface-sunken text-text'"
          >{{ selectedDay.number }}</span>
          <span>
            <span class="block font-display text-h5 text-text first-letter:uppercase">{{ selectedDay.weekday }}</span>
            <span class="block text-caption text-text-muted">{{ selectedDay.month }}<template v-if="selectedDay.isToday"> · hoje</template></span>
          </span>
        </h2>

        <p v-if="calendar.selectedDayAppointments.value.length === 0" class="mt-4 text-body-sm text-text-muted">
          Nenhum agendamento neste dia.
        </p>

        <ul v-else class="mt-4 space-y-2">
          <li v-for="appt in calendar.selectedDayAppointments.value" :key="appt.id">
            <div v-if="editingId === appt.id" class="rounded-md border border-border-strong p-4">
              <AppointmentForm
                v-bind="formOptions"
                :initial="appt"
                @submit="(a) => handleUpdate(appt.id, a)"
                @cancel="editingId = null"
              />
            </div>
            <AppointmentItem
              v-else
              :appointment="appt"
              :client-name="clientName(appt.client)"
              :detail="detailOf(appt)"
              :role="auth.role"
              :busy="pendingActionId === appt.id || requestingId === appt.id"
              @edit="editingId = appt.id"
              @confirm="confirmAppointment(appt)"
              @no-show="noShowTargetId = appt.id"
              @reopen="changeStatus(appt.id, 'reopen')"
              @cancel="cancelTargetId = appt.id"
              @request-confirmation="askConfirmation(appt)"
              @start="startSession(appt)"
            />
          </li>
        </ul>
      </div>
    </section>

    <AvailabilitySection class="mt-6" />

    <ConfirmDialog
      :open="cancelTargetId !== null"
      title="Cancelar consulta"
      description="O horário fica livre e o link de confirmação deixa de valer. Se o paciente mudar de ideia, dá para reabrir a consulta."
      confirm-label="Cancelar consulta"
      @update:open="(open) => { if (!open) cancelTargetId = null; }"
      @confirm="confirmCancel"
    />
    <ConfirmDialog
      :open="noShowTargetId !== null"
      title="Registrar falta"
      description="O paciente confirmou e não compareceu. A falta consome uma sessão do pacote e o horário continua ocupado."
      confirm-label="Registrar falta"
      @update:open="(open) => { if (!open) noShowTargetId = null; }"
      @confirm="confirmNoShow"
    />
    <ConfirmDialog
      :open="resendTarget !== null"
      title="Gerar novo link de confirmação"
      description="Já existe um link enviado a este paciente. Gerar outro faz o link anterior deixar de funcionar."
      confirm-label="Gerar novo link"
      @update:open="(open) => { if (!open) resendTarget = null; }"
      @confirm="confirmResend"
    />
  </div>
</template>

<style>
/* O v-calendar traz azul e fonte próprios: aqui ele usa o verde e as fontes do Cadência. */
.agenda-calendar.vc-container,
.agenda-calendar .vc-blue,
.agenda-calendar.vc-blue {
  --vc-font-family: var(--font-body);
  --vc-accent-50: var(--color-primary-50);
  --vc-accent-100: var(--color-primary-100);
  --vc-accent-200: var(--color-primary-200);
  --vc-accent-300: var(--color-primary-300);
  --vc-accent-400: var(--color-primary-400);
  --vc-accent-500: var(--color-primary-500);
  --vc-accent-600: var(--color-primary-600);
  --vc-accent-700: var(--color-primary-700);
  --vc-accent-800: var(--color-primary-800);
  --vc-accent-900: var(--color-primary-900);
}
/* O ponto de "tem consulta" fica abaixo do círculo do dia, sem se fundir com ele. */
.agenda-calendar .vc-dots {
  transform: translateY(4px);
}
.agenda-calendar .vc-day {
  min-height: 38px;
}
.agenda-calendar .vc-weekday,
.agenda-calendar .vc-arrow {
  color: var(--color-text-muted);
}
.agenda-calendar .vc-title {
  font-family: var(--font-display);
  text-transform: capitalize;
}
</style>
