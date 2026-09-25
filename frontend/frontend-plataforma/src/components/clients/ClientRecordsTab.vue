<script setup lang="ts">
import { ref } from 'vue';
import { clinicalFields, parseClinicalContent } from '@/lib/clinicalContent';
import { formatDateTime } from '@/lib/datetime';
import { labelClass } from '@/constants/formClasses';
import type { Appointment } from '@/types/appointment';
import type { ClinicalRecord } from '@/types/clinicalRecord';
import type { PaginatedEnvelope } from '@/types/api';
import ClinicalRecordFields from '@/components/forms/ClinicalRecordFields.vue';
import Button from '@/components/ui/Button.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Pagination from '@/components/ui/Pagination.vue';
import Skeleton from '@/components/ui/Skeleton.vue';

// `create` e `update` devolvem se deu certo: só então o formulário fecha.
const props = defineProps<{
  records: ClinicalRecord[];
  pagination: PaginatedEnvelope<ClinicalRecord>['pagination'] | null;
  loading: boolean;
  error: string | null;
  saving: boolean;
  removingId: number | null;
  appointments: Appointment[];
  appointmentLabel: (appt: Appointment) => string;
  create: (content: string, appointmentId?: number) => Promise<boolean>;
  update: (id: number, content: string) => Promise<boolean>;
}>();
const emit = defineEmits<{ remove: [id: number]; changePage: [page: number] }>();

const showForm = ref(false);
const newContent = ref('');
const newAppointment = ref<number | ''>('');
const formError = ref<string | null>(null);
const editingId = ref<number | null>(null);
const editingContent = ref('');
const deleteTargetId = ref<number | null>(null);

function blocksOf(raw: string) {
  const content = parseClinicalContent(raw);
  return clinicalFields.filter(({ key }) => content[key].trim()).map(({ key, label }) => ({ key, label, text: content[key] }));
}

function relatedAppointment(id: number) {
  return props.appointments.find((a) => a.id === id);
}

function closeForm() {
  showForm.value = false;
  formError.value = null;
}

async function submitNew() {
  formError.value = null;
  if (!parseClinicalContent(newContent.value).evolucao.trim()) {
    formError.value = 'Preencha a evolução da sessão.';
    return;
  }
  if (await props.create(newContent.value.trim(), newAppointment.value || undefined)) {
    newContent.value = '';
    newAppointment.value = '';
    closeForm();
  }
}

function startEdit(record: ClinicalRecord) {
  editingId.value = record.id;
  editingContent.value = record.content;
}

async function submitEdit() {
  if (!editingId.value) return;
  if (await props.update(editingId.value, editingContent.value.trim())) editingId.value = null;
}

function confirmDelete() {
  if (deleteTargetId.value != null) emit('remove', deleteTargetId.value);
  deleteTargetId.value = null;
}

function changePage(page: number) {
  editingId.value = null;
  emit('changePage', page);
}
</script>

<template>
  <section>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-body-sm text-text-muted">Visível apenas para o terapeuta responsável.</p>
      <Button v-if="!showForm" size="sm" @click="showForm = true">Novo registro</Button>
    </div>

    <form v-if="showForm" class="mt-4 space-y-4 rounded-lg border border-border bg-surface p-5" novalidate @submit.prevent="submitNew">
      <h2 class="font-display text-h6 text-text">Novo registro</h2>
      <ClinicalRecordFields v-model="newContent" :disabled="saving" />
      <div>
        <label for="new-record-appointment" :class="labelClass">Consulta relacionada (opcional)</label>
        <select
          id="new-record-appointment"
          v-model="newAppointment"
          class="h-10 w-full max-w-md rounded-md border border-border bg-surface px-3 text-body-sm text-text focus-visible:border-primary-600"
        >
          <option value="">Nenhuma</option>
          <option v-for="appt in appointments" :key="appt.id" :value="appt.id">{{ appointmentLabel(appt) }}</option>
        </select>
      </div>
      <p v-if="formError" role="alert" class="text-body-sm text-error">{{ formError }}</p>
      <div class="flex gap-2">
        <Button type="submit" size="sm" :loading="saving">Adicionar registro</Button>
        <Button type="button" size="sm" variant="ghost" @click="closeForm">Cancelar</Button>
      </div>
    </form>

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">{{ error }}</p>
    <div v-else-if="loading" class="mt-4" aria-busy="true"><Skeleton variant="card" /></div>
    <div v-else-if="records.length === 0 && !showForm" class="mt-4 rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center">
      <p class="font-display text-h6 text-text">Nenhum registro ainda</p>
      <p class="mt-1 text-body-sm text-text-muted">As anotações das sessões deste cliente ficam aqui.</p>
      <Button class="mt-4" size="sm" @click="showForm = true">Criar o primeiro registro</Button>
    </div>
    <ul v-else class="mt-4 space-y-4">
      <li v-for="record in records" :key="record.id" class="rounded-lg border border-border bg-surface p-5">
        <template v-if="editingId === record.id">
          <ClinicalRecordFields v-model="editingContent" :disabled="saving" />
          <div class="mt-3 flex gap-2">
            <Button size="sm" :loading="saving" @click="submitEdit">Salvar</Button>
            <Button size="sm" variant="ghost" @click="editingId = null">Cancelar</Button>
          </div>
        </template>
        <template v-else>
          <div class="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
            <div>
              <p class="text-body-sm font-medium text-text">{{ formatDateTime(record.recordedAt) }}</p>
              <p v-if="record.appointment && relatedAppointment(record.appointment)" class="text-caption text-text-muted">
                Consulta: {{ appointmentLabel(relatedAppointment(record.appointment)!) }}
              </p>
            </div>
            <div class="flex gap-1">
              <Button size="sm" variant="ghost" @click="startEdit(record)">Editar</Button>
              <Button size="sm" variant="ghost" :disabled="removingId === record.id" @click="deleteTargetId = record.id">
                <span class="text-error">Excluir</span>
              </Button>
            </div>
          </div>
          <div class="mt-3 space-y-4">
            <div v-for="block in blocksOf(record.content)" :key="block.key" :class="block.key === 'pontosAtencao' ? 'rounded-md border-l-4 border-warning bg-warning-bg px-3 py-2' : ''">
              <h3 class="text-label uppercase tracking-label text-text-muted">{{ block.label }}</h3>
              <p class="mt-1 whitespace-pre-wrap text-body-sm text-text">{{ block.text }}</p>
            </div>
          </div>
        </template>
      </li>
    </ul>
    <Pagination v-if="pagination && !loading" :page="pagination.page" :total-pages="pagination.total_pages" @change="changePage" />

    <ConfirmDialog
      :open="deleteTargetId !== null"
      title="Excluir registro de prontuário"
      description="Essa ação não pode ser desfeita."
      @update:open="(open) => { if (!open) deleteTargetId = null; }"
      @confirm="confirmDelete"
    />
  </section>
</template>
