<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router';
import { backApi } from '@/services/api/client';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { Appointment } from '@/types/appointment';
import type { ClinicalRecord } from '@/types/clinicalRecord';
import type { Client } from '@/types/client';
import ClinicalRecordFields from '@/components/forms/ClinicalRecordFields.vue';
import Button from '@/components/ui/Button.vue';
import Badge from '@/components/ui/Badge.vue';
import { clinicalFields, clinicalSaveError, parseClinicalContent } from '@/lib/clinicalContent';
import { formatDate, formatDateTime } from '@/lib/datetime';
import { APPOINTMENT_STATUS_LABEL, APPOINTMENT_STATUS_VARIANT } from '@/constants/appointmentStatus';

const AUTOSAVE_MS = 30_000;

const props = defineProps<{ id: string }>();
const appointment = ref<Appointment | null>(null);
const patient = ref<Client | null>(null);
const record = ref<ClinicalRecord | null>(null);
const previous = ref<ClinicalRecord | null>(null);
const content = ref('');
const savedContent = ref('');
const loading = ref(true);
const busy = ref(false);
const error = ref('');
const notice = ref('');
const autosavedAt = ref('');
const autosaveFailed = ref(false);
const editingAfterCompletion = ref(false);
const now = ref(Date.now());
const timer = setInterval(() => { now.value = Date.now(); }, 1000);
const dirty = computed(() => content.value !== savedContent.value);
const inProgress = computed(() => appointment.value?.status === 'IN_PROGRESS');
// Em atendimento o prontuário é editável; depois de concluída, só quando o terapeuta pede para corrigir.
const editable = computed(() => inProgress.value || editingAfterCompletion.value);
const elapsed = computed(() => {
  if (!appointment.value?.startedAt) return '00:00:00';
  const end = appointment.value.finishedAt ? Date.parse(appointment.value.finishedAt) : now.value;
  const seconds = Math.max(0, Math.floor((end - Date.parse(appointment.value.startedAt)) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
});
const statusText = computed(() => {
  if (dirty.value) return autosaveFailed.value ? 'Alterações não salvas — o salvamento automático falhou' : 'Alterações não salvas';
  return autosavedAt.value ? `Salvo automaticamente às ${autosavedAt.value}` : 'Anotações atualizadas';
});
// O que o terapeuta precisa ter à vista ao entrar na sessão: o que ficou de atenção e de importante na anterior.
const previousBlocks = computed(() => {
  if (!previous.value) return [];
  const parsed = parseClinicalContent(previous.value.content);
  return clinicalFields
    .filter(({ key }) => (key === 'pontosAtencao' || key === 'pontosImportantes') && parsed[key].trim())
    .map(({ key, label }) => ({ key, label, text: parsed[key] }));
});

function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value) { event.preventDefault(); event.returnValue = ''; }
}
// Sair (ou trocar de consulta na mesma tela) com anotações não salvas pede confirmação; recusar
// mantém a consulta e o rascunho. Durante um salvamento em andamento a navegação fica bloqueada.
function confirmLeave() {
  return !busy.value && (!dirty.value || window.confirm('Há anotações não salvas. Deseja sair sem salvar?'));
}
onBeforeRouteLeave(confirmLeave);
onBeforeRouteUpdate(confirmLeave);

// Só a carga mais recente vale: a resposta lenta de uma consulta anterior nunca sobrescreve a atual.
let loadVersion = 0;
async function load(id: string) {
  const version = ++loadVersion;
  loading.value = true;
  error.value = '';
  notice.value = '';
  autosavedAt.value = '';
  autosaveFailed.value = false;
  editingAfterCompletion.value = false;
  appointment.value = null;
  patient.value = null;
  record.value = null;
  previous.value = null;
  content.value = '';
  savedContent.value = '';
  try {
    const loaded = (await backApi<ApiEnvelope<Appointment>>(`/api/v1/appointments/${id}`)).data;
    if (version !== loadVersion) return;
    const [clientResponse, recordsResponse, historyResponse] = await Promise.all([
      backApi<ApiEnvelope<Client>>(`/api/v1/clients/${loaded.client}`),
      backApi<PaginatedEnvelope<ClinicalRecord>>(`/api/v1/clinical-records?appointment=${id}&per_page=1`),
      // Contexto da sessão anterior é um extra: se falhar, o atendimento abre do mesmo jeito.
      backApi<PaginatedEnvelope<ClinicalRecord>>(`/api/v1/clinical-records?client=${loaded.client}&per_page=3`).catch(() => null),
    ]);
    if (version !== loadVersion) return;
    appointment.value = loaded;
    patient.value = clientResponse.data;
    record.value = recordsResponse.data[0] ?? null;
    content.value = record.value?.content ?? '';
    savedContent.value = content.value;
    previous.value = historyResponse?.data.find(
      (item) => item.appointment !== loaded.id && (!item.recordedAt || item.recordedAt < loaded.startsAt),
    ) ?? null;
  } catch {
    if (version === loadVersion) error.value = 'Não foi possível abrir este atendimento. Volte à agenda e tente novamente.';
  } finally {
    if (version === loadVersion) loading.value = false;
  }
}
watch(() => props.id, load, { immediate: true });

// Salvamento automático: só no servidor (nada de rascunho no navegador, por causa do sigilo clínico),
// só com a evolução preenchida, e sem travar a digitação (não usa `busy`).
async function autosave() {
  if (!inProgress.value || busy.value || !dirty.value) return;
  if (!parseClinicalContent(content.value).evolucao.trim()) return;
  try {
    if (await persist(true)) {
      autosavedAt.value = new Date().toTimeString().slice(0, 5);
      autosaveFailed.value = false;
    }
  } catch {
    autosaveFailed.value = true;
  }
}
const autosaveTimer = setInterval(autosave, AUTOSAVE_MS);

onMounted(() => window.addEventListener('beforeunload', beforeUnload));
onUnmounted(() => {
  clearInterval(timer);
  clearInterval(autosaveTimer);
  window.removeEventListener('beforeunload', beforeUnload);
});

// Gravações em fila: salvar à mão enquanto o salvamento automático está em voo espera ele terminar,
// senão os dois fariam POST e o prontuário sairia duplicado.
let writes: Promise<unknown> = Promise.resolve();
function persist(silent = false): Promise<boolean> {
  const run = () => write(silent);
  const result = writes.then(run, run);
  writes = result.catch(() => undefined);
  return result;
}
async function write(silent: boolean): Promise<boolean> {
  if (!appointment.value || !patient.value) return false;
  const version = loadVersion;
  const sent = content.value;
  if (!parseClinicalContent(sent).evolucao.trim()) {
    if (!silent) error.value = 'Preencha a evolução da sessão antes de salvar ou concluir.';
    return false;
  }
  const payload = record.value ? { content: sent } : {
    content: sent, client: patient.value.id, appointment: appointment.value.id,
  };
  const response = await backApi<ApiEnvelope<ClinicalRecord>>(
    record.value ? `/api/v1/clinical-records/${record.value.id}` : '/api/v1/clinical-records',
    { method: record.value ? 'PATCH' : 'POST', body: JSON.stringify(payload) },
  );
  if (version !== loadVersion) return true; // a tela já trocou de consulta: não mexe no estado da nova
  record.value = response.data;
  savedContent.value = sent; // o que foi enviado, não o que está na tela agora (pode ter havido digitação no meio)
  if (!silent) notice.value = 'Anotações salvas no prontuário.';
  return true;
}
async function save(finish = false) {
  if (busy.value || !editable.value) return;
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    if (await persist() && finish) {
      appointment.value = (await backApi<ApiEnvelope<Appointment>>(`/api/v1/appointments/${props.id}/complete`, { method: 'PATCH' })).data;
      notice.value = 'Consulta concluída e prontuário salvo.';
    } else if (!finish && !inProgress.value && !error.value) {
      editingAfterCompletion.value = false;
      notice.value = 'Alterações salvas no prontuário.';
    }
  } catch (err) {
    error.value = clinicalSaveError(err) ?? 'Não foi possível salvar ou concluir. Suas anotações continuam nesta tela; tente novamente.';
  }
  finally { busy.value = false; }
}
function cancelCorrection() {
  content.value = savedContent.value;
  editingAfterCompletion.value = false;
  error.value = '';
  notice.value = '';
}
</script>

<template>
  <section class="space-y-6">
    <RouterLink to="/agenda" class="text-body-sm text-primary-700 hover:underline">← Voltar à agenda</RouterLink>
    <p v-if="loading" role="status">Abrindo atendimento…</p>
    <p v-if="error" role="alert" class="rounded-xl bg-error-bg p-4 text-error">{{ error }}</p>
    <template v-if="!loading && appointment && patient">
      <header class="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border bg-surface p-6">
        <div>
          <p class="text-caption text-text-muted">ATENDIMENTO · PRONTUÁRIO CLÍNICO</p>
          <h1 class="mt-2 font-display text-h4 text-text">{{ patient.name }}</h1>
          <p class="mt-1 text-body-sm text-text-muted">{{ formatDateTime(appointment.startsAt) }}</p>
        </div>
        <div class="space-y-2 text-right">
          <Badge :variant="APPOINTMENT_STATUS_VARIANT[appointment.status]">{{ APPOINTMENT_STATUS_LABEL[appointment.status] }}</Badge>
          <p class="font-mono text-h4 tabular-nums text-primary-700" aria-label="Tempo de atendimento">{{ elapsed }}</p>
        </div>
      </header>
      <div class="grid items-start gap-6 xl:grid-cols-[240px_minmax(0,1fr)]">
        <aside class="space-y-4 rounded-2xl border border-border bg-surface p-5">
          <h2 class="font-medium text-text">Anotações da sessão</h2>
          <p class="text-body-sm text-text-muted">Evolução, observações e próximos pontos de cuidado, vinculados a este atendimento.</p>
          <p class="rounded-xl bg-surface-sunken p-3 text-caption text-text-muted">Sigilo clínico: somente o terapeuta responsável acessa este conteúdo.</p>
          <section v-if="previous" aria-labelledby="previous-session" class="space-y-3 border-t border-border pt-4">
            <h3 id="previous-session" class="font-medium text-text">Sessão anterior<span v-if="previous.recordedAt" class="font-normal text-text-muted"> · {{ formatDate(previous.recordedAt) }}</span></h3>
            <p v-if="previousBlocks.length === 0" class="text-body-sm text-text-muted">Sem pontos de atenção registrados.</p>
            <div
              v-for="block in previousBlocks"
              :key="block.key"
              :class="block.key === 'pontosAtencao' ? 'rounded-md border-l-4 border-warning bg-warning-bg px-3 py-2' : ''"
            >
              <h4 class="text-label uppercase tracking-label text-text-muted">{{ block.label }}</h4>
              <p class="mt-1 whitespace-pre-wrap text-body-sm text-text">{{ block.text }}</p>
            </div>
          </section>
          <RouterLink :to="`/clientes/${patient.id}#prontuario`" class="block text-body-sm text-primary-700 hover:underline">Ver histórico do paciente</RouterLink>
        </aside>
        <form class="min-w-0 space-y-5 rounded-2xl border border-border bg-surface p-4 sm:p-6" @submit.prevent="save()">
          <ClinicalRecordFields v-model="content" :disabled="busy || !editable" />
          <p v-if="notice" role="status" class="text-body-sm text-success">{{ notice }}</p>
          <div v-if="inProgress" class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <p class="text-caption" :class="dirty && autosaveFailed ? 'text-error' : 'text-text-muted'">{{ statusText }}</p>
            <div class="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary" :disabled="busy">Salvar anotações</Button>
              <Button type="button" :loading="busy" :disabled="busy" @click="save(true)">Salvar e concluir consulta</Button>
            </div>
          </div>
          <div v-else-if="appointment.status === 'COMPLETED'" class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <p class="text-caption text-text-muted">{{ editingAfterCompletion ? statusText : 'Consulta concluída. O prontuário pode ser corrigido a qualquer momento.' }}</p>
            <div class="flex flex-wrap gap-2">
              <template v-if="editingAfterCompletion">
                <Button type="button" variant="ghost" :disabled="busy" @click="cancelCorrection">Cancelar</Button>
                <Button type="submit" :loading="busy" :disabled="busy">Salvar alterações</Button>
              </template>
              <Button v-else type="button" variant="secondary" @click="editingAfterCompletion = true">Editar anotações</Button>
            </div>
          </div>
        </form>
      </div>
    </template>
  </section>
</template>
