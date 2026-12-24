<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { ClipboardList } from '@lucide/vue';
import Skeleton from '@/components/ui/Skeleton.vue';
import Pagination from '@/components/ui/Pagination.vue';
import ModuleBanner from '@/components/layout/ModuleBanner.vue';
import { backApi } from '@/services/api/client';
import { useLoadState } from '@/composables/useRequestState';
import { toQuery } from '@/lib/query';
import { formatDate } from '@/lib/datetime';
import { LIMITS } from '@/lib/fieldLimits';
import { inputClass } from '@/constants/formClasses';
import type { PaginatedEnvelope } from '@/types/api';

// Só nome, quantidade e data: o texto clínico não passa por esta tela.
interface RecordPatient {
  id: number;
  name: string;
  totalRecords: number;
  lastRecordedAt: string | null;
}

const patients = ref<RecordPatient[]>([]);
const pagination = ref<PaginatedEnvelope<RecordPatient>['pagination'] | null>(null);
const search = ref('');
const page = ref(1);
const { showLoading, error, run } = useLoadState();

function load() {
  run(
    () => backApi<PaginatedEnvelope<RecordPatient>>(`/api/v1/clinical-records/patients?${toQuery({ page: page.value, per_page: 10, search: search.value || undefined })}`),
    (res) => {
      patients.value = res.data;
      pagination.value = res.pagination;
    },
    'Não foi possível carregar os prontuários. Tente novamente em instantes.',
  );
}

let searchTimer: ReturnType<typeof setTimeout>;
watch(search, () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    load();
  }, 400);
});
onUnmounted(() => clearTimeout(searchTimer));

function changePage(next: number) {
  page.value = next;
  load();
}

function summary(patient: RecordPatient) {
  if (!patient.lastRecordedAt) return 'Sem registros';
  const count = patient.totalRecords === 1 ? '1 registro' : `${patient.totalRecords} registros`;
  return `${count} · último em ${formatDate(patient.lastRecordedAt)}`;
}

onMounted(load);
</script>

<template>
  <div>
    <ModuleBanner :icon="ClipboardList" title="Prontuários" subtitle="Escolha um paciente para abrir o histórico clínico." />

    <input
      v-model="search"
      :maxlength="LIMITS.search"
      :class="[inputClass, 'mt-6 max-w-xs']"
      type="search"
      placeholder="Buscar por nome…"
      aria-label="Buscar paciente por nome"
    />

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">{{ error }}</p>

    <div v-else-if="showLoading" class="mt-4 space-y-3" aria-busy="true">
      <Skeleton v-for="n in 5" :key="n" variant="card" />
    </div>

    <template v-else>
      <p v-if="patients.length === 0" class="mt-6 text-body-sm text-text-muted">Nenhum paciente encontrado.</p>

      <ul v-else class="mt-4 space-y-3">
        <li v-for="patient in patients" :key="patient.id">
          <RouterLink
            :to="`/prontuarios/${patient.id}`"
            class="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-strong"
          >
            <p class="font-medium text-text">{{ patient.name }}</p>
            <p class="text-body-sm text-text-muted">{{ summary(patient) }}</p>
          </RouterLink>
        </li>
      </ul>

      <Pagination v-if="pagination" :page="pagination.page" :total-pages="pagination.total_pages" @change="changePage" />
    </template>
  </div>
</template>
