<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Calendar } from 'v-calendar';
import 'v-calendar/style.css';
import { CalendarDays } from '@lucide/vue';
import { useAgendaCalendar } from '@/composables/useAgendaCalendar';
import { useAppointmentDetail } from '@/composables/useAppointmentDetail';
import { useAppointments } from '@/composables/useAppointments';
import { useClientOptions } from '@/composables/useClientOptions';
import { useConfirmationInvite } from '@/composables/useConfirmationInvite';
import { usePackages } from '@/composables/usePackages';
import { useProfessionalOptions } from '@/composables/useProfessionalOptions';
import { useServices } from '@/composables/useServices';
import { useTheme } from '@/composables/useTheme';
import { useToast } from '@/composables/useToast';
import { useAuthStore } from '@/stores/auth';
import type { Appointment, AppointmentAction, AppointmentStatus, NewAppointment } from '@/types/appointment';
import AgendaFilters from '@/components/calendar/AgendaFilters.vue';
import AppointmentItem from '@/components/calendar/AppointmentItem.vue';
import AvailabilitySection from '@/components/calendar/AvailabilitySection.vue';
import ConfirmationInviteBanner from '@/components/calendar/ConfirmationInviteBanner.vue';
import AppointmentForm from '@/components/forms/AppointmentForm.vue';
import ModuleBanner from '@/components/layout/ModuleBanner.vue';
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
const { packages, loadAll: loadPackages } = usePackages();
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

async function handleCreate(appt: NewAppointment) {
  if (!await create(appt)) return;
  toast.success(appt.recurrence ? `${appt.occurrences} consultas agendadas.` : 'Consulta agendada.');
  showNewForm.value = false;
  // A série nasce inteira no Back; a resposta traz só a 1ª consulta.
  if (appt.recurrence) reload();
}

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
  saving: saving.value,
}));
</script>

<template>
  <div>
    <ConfirmationInviteBanner v-if="invite" v-bind="invite" @close="invite = null" />
    <ModuleBanner
      :icon="CalendarDays"
      title="Agenda"
      subtitle="Calendário de atendimentos e horários de disponibilidade."
    />

    <div class="mt-4 flex flex-wrap items-end justify-between gap-3">
      <AgendaFilters v-model:status="filterStatus" v-model:client="filterClient" v-model:service="filterService" :clients="clients" :services="services" />
      <Button variant="primary" size="sm" @click="showNewForm = !showNewForm">
        {{ showNewForm ? 'Cancelar' : '+ Nova consulta' }}
      </Button>
    </div>

    <div v-if="showNewForm" class="mt-4 rounded-lg border border-border bg-surface p-4">
      <AppointmentForm
        v-bind="formOptions"
        :preset-client="presetClient"
        :preset-package="presetPackage"
        @submit="handleCreate"
        @cancel="showNewForm = false"
      />
    </div>

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
      {{ error }}
    </p>

    <!-- Skeleton só na primeira carga: numa atualização em segundo plano (30 s, foco, troca de mês)
         desmontar o calendário o devolve ao mês atual. Erro vira aviso acima, sem sumir com a agenda. -->
    <div v-if="showLoading && appointments.length === 0" class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[auto_1fr]" aria-busy="true">
      <div class="h-80 w-full animate-pulse rounded-lg bg-surface-sunken motion-reduce:animate-none lg:w-80" aria-hidden="true" />
      <Skeleton variant="card" />
    </div>

    <div v-else class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[auto_1fr]">
      <Calendar
        :attributes="calendar.attributes.value"
        :is-dark="isDark"
        expanded
        borderless
        transparent
        title-position="left"
        @dayclick="calendar.onDayClick"
        @update:pages="calendar.onPagesUpdate"
      />

      <div class="rounded-lg border border-border bg-surface p-4">
        <h2 class="mb-1 font-display text-h6 text-text">
          {{ new Date(`${calendar.selectedDate.value}T00:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }) }}
        </h2>

        <p v-if="calendar.selectedDayAppointments.value.length === 0" class="mt-3 text-body-sm text-text-muted">
          Nenhum agendamento neste dia.
        </p>

        <ul v-else class="mt-3 divide-y divide-border">
          <li v-for="appt in calendar.selectedDayAppointments.value" :key="appt.id" class="py-3">
            <AppointmentForm
              v-if="editingId === appt.id"
              v-bind="formOptions"
              :initial="appt"
              @submit="(a) => handleUpdate(appt.id, a)"
              @cancel="editingId = null"
            />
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
    </div>

    <AvailabilitySection class="mt-8" />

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
