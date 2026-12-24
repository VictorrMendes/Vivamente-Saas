<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppointmentDetail } from '@/composables/useAppointmentDetail';
import { useClient } from '@/composables/useClient';
import { useClientTimeline } from '@/composables/useClientTimeline';
import { useClinicalRecords } from '@/composables/useClinicalRecords';
import { usePackages } from '@/composables/usePackages';
import { useServices } from '@/composables/useServices';
import { useToast } from '@/composables/useToast';
import { useAuthStore } from '@/stores/auth';
import { ageFrom } from '@/lib/clientProfile';
import { formatDateTime } from '@/lib/datetime';
import type { Appointment } from '@/types/appointment';
import type { NewClient } from '@/types/client';
import Skeleton from '@/components/ui/Skeleton.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import ClientHeader from '@/components/clients/ClientHeader.vue';
import ClientSummary from '@/components/clients/ClientSummary.vue';
import ClientDetailsCard from '@/components/clients/ClientDetailsCard.vue';
import ClientUpcomingCard from '@/components/clients/ClientUpcomingCard.vue';
import ClientAppointmentsTab from '@/components/clients/ClientAppointmentsTab.vue';
import ClientRecordsTab from '@/components/clients/ClientRecordsTab.vue';
import ClientPlanDialog from '@/components/clients/ClientPlanDialog.vue';

const props = defineProps<{ id: string }>();
const router = useRouter();
const route = useRoute();
const toast = useToast();
const auth = useAuthStore();
const isTherapist = computed(() => auth.role === 'THERAPIST');
// Vue Router só entrega params como string — convertemos na fronteira, aqui.
const clientId = computed(() => Number(props.id));

const {
  client,
  showLoading,
  error,
  appointments,
  appointmentsError,
  saving,
  saveError,
  deleting,
  deleteError,
  load,
  loadAppointments,
  update,
  remove,
} = useClient();
const { services, load: loadServices } = useServices();
const { packages, load: loadPackages } = usePackages();
const records = useClinicalRecords();

// Falhas de salvar/excluir viram toast (validação de campo continua junto do formulário).
watch(saveError, (message) => { if (message) toast.error(message); });
watch(deleteError, (message) => { if (message) toast.error(message); });
watch(records.saveError, (message) => { if (message) toast.error(message); });

const { upcoming, history, next, completedCount } = useClientTimeline(appointments);
const activePackage = computed(() => packages.value.find((p) => p.status === 'ACTIVE'));
const age = computed(() => ageFrom(client.value?.birthDate));

const detailOf = useAppointmentDetail(services);
const appointmentLabel = (appt: Appointment) => `${formatDateTime(appt.startsAt)} — ${detailOf(appt)}`;

type Tab = 'geral' | 'consultas' | 'prontuario';
const fromRecords = route.path.startsWith('/prontuarios/');
const tab = ref<Tab>((fromRecords || route.hash === '#prontuario') && isTherapist.value ? 'prontuario' : 'geral');
const tabs = computed(() => [
  { key: 'geral' as const, label: 'Visão geral' },
  { key: 'consultas' as const, label: 'Consultas', count: appointments.value.length },
  ...(isTherapist.value ? [{ key: 'prontuario' as const, label: 'Prontuário', count: records.pagination.value?.total }] : []),
]);

// Dado clínico só trafega (e só gera "view" na auditoria) quando o terapeuta abre a aba.
watch(tab, (key) => {
  if (key === 'prontuario' && isTherapist.value && !records.pagination.value && !records.loading.value) records.load(clientId.value);
}, { immediate: true });

async function saveClient(data: NewClient) {
  const ok = await update(clientId.value, data);
  if (ok) toast.success('Dados do cliente atualizados.');
  return ok;
}

async function addRecord(content: string, appointmentId?: number) {
  const ok = await records.create(clientId.value, content, appointmentId);
  if (ok) toast.success('Registro adicionado ao prontuário.');
  return ok;
}

async function editRecord(id: number, content: string) {
  const ok = await records.update(id, content);
  if (ok) toast.success('Registro atualizado.');
  return ok;
}

const planDialogOpen = ref(false);
const deleteConfirmOpen = ref(false);
async function deleteClient() {
  deleteConfirmOpen.value = false;
  if (await remove(clientId.value)) router.push('/clientes');
}

const reloadActivePackage = () => loadPackages({ client: clientId.value, status: 'ACTIVE' });

onMounted(() => {
  load(clientId.value);
  loadAppointments(clientId.value);
  loadServices();
  reloadActivePackage();
});
</script>

<template>
  <div>
    <RouterLink :to="fromRecords ? '/prontuarios' : '/clientes'" class="text-body-sm text-text-muted hover:text-text">← Voltar para {{ fromRecords ? 'Prontuários' : 'Clientes' }}</RouterLink>

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
      {{ error }}
    </p>

    <div v-else-if="showLoading" class="mt-4 space-y-4" aria-busy="true">
      <Skeleton variant="card" />
      <Skeleton variant="card" />
    </div>

    <template v-else-if="client">
      <ClientHeader :client="client" :age="age" :deleting="deleting" @open-plan="planDialogOpen = true" @request-delete="deleteConfirmOpen = true" />
      <ClientSummary
        :next="next"
        :next-detail="next ? detailOf(next) : ''"
        :completed-count="completedCount"
        :active-package="activePackage"
        @assign-package="planDialogOpen = true"
      />

      <div role="tablist" aria-label="Seções do cliente" class="mt-8 flex gap-1 overflow-x-auto border-b border-border">
        <button
          v-for="t in tabs"
          :id="`tab-${t.key}`"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="tab === t.key"
          :aria-controls="`panel-${t.key}`"
          class="-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-body-sm font-medium transition-colors"
          :class="tab === t.key ? 'border-primary-600 text-primary-700' : 'border-transparent text-text-muted hover:text-text'"
          @click="tab = t.key"
        >
          {{ t.label }}
          <span v-if="t.count" class="rounded-pill bg-surface-sunken px-1.5 text-caption text-text-muted">{{ t.count }}</span>
        </button>
      </div>

      <section v-show="tab === 'geral'" id="panel-geral" role="tabpanel" aria-labelledby="tab-geral" class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <ClientDetailsCard class="lg:col-span-3" :client="client" :age="age" :saving="saving" :save="saveClient" />
        <ClientUpcomingCard
          class="lg:col-span-2"
          :upcoming="upcoming"
          :has-appointments="appointments.length > 0"
          :error="appointmentsError"
          :detail-of="detailOf"
          @view-all="tab = 'consultas'"
        />
      </section>

      <ClientAppointmentsTab
        v-show="tab === 'consultas'"
        id="panel-consultas"
        role="tabpanel"
        aria-labelledby="tab-consultas"
        class="mt-6"
        :upcoming="upcoming"
        :history="history"
        :error="appointmentsError"
        :detail-of="detailOf"
      />

      <!-- Prontuário (só o terapeuta responsável — nunca ADMIN) -->
      <ClientRecordsTab
        v-if="isTherapist"
        v-show="tab === 'prontuario'"
        id="prontuario"
        role="tabpanel"
        aria-labelledby="tab-prontuario"
        class="mt-6"
        :records="records.records.value"
        :pagination="records.pagination.value"
        :loading="records.loading.value"
        :error="records.error.value"
        :saving="records.saving.value"
        :removing-id="records.removingId.value"
        :appointments="appointments"
        :appointment-label="appointmentLabel"
        :create="addRecord"
        :update="editRecord"
        @remove="records.remove"
        @change-page="(page) => records.load(clientId, page)"
      />
    </template>

    <ClientPlanDialog
      v-if="client"
      v-model:open="planDialogOpen"
      :client-id="client.id"
      :client-name="client.name"
      @changed="reloadActivePackage"
    />
    <ConfirmDialog
      :open="deleteConfirmOpen"
      title="Excluir cliente"
      description="Essa ação não pode ser desfeita."
      @update:open="(open) => { deleteConfirmOpen = open; }"
      @confirm="deleteClient"
    />
  </div>
</template>
