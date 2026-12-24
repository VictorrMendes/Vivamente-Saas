<script setup lang="ts">
import { LIMITS } from '@/lib/fieldLimits';
import FieldCount from '@/components/ui/FieldCount.vue';
import { computed, nextTick, reactive, ref, useId, watch } from 'vue';
import { fetchLastAppointment } from '@/composables/useAppointments';
import type { Appointment, AppointmentModality, AppointmentRecurrence, NewAppointment } from '@/types/appointment';
import type { Client } from '@/types/client';
import type { Service } from '@/types/service';
import type { Package, PackagePlan } from '@/types/package';
import type { Professional } from '@/types/professional';
import type { UserRole } from '@/types/auth';
import { APPOINTMENT_MODALITY_LABEL } from '@/constants/appointmentModality';
import { formatDate, toDateOnly } from '@/lib/datetime';
import Button from '@/components/ui/Button.vue';
import { inputClass, labelClass } from '@/constants/formClasses';

const props = defineProps<{
  initial?: Appointment;
  /** Pré-preenche cliente/pacote numa consulta nova (ex.: link "Nova consulta" a partir de um pacote). */
  presetClient?: number;
  presetPackage?: number;
  role: UserRole | null;
  clients: Client[];
  services: Service[];
  packages: Package[];
  /** Modelos do catálogo: aparecem no seletor e são atribuídos ao cliente ao salvar. */
  plans?: PackagePlan[];
  /** Só usado quando role === 'ADMIN' — o Back exige professional explícito nesse caso. */
  professionals?: Professional[];
  saving: boolean;
}>();
const emit = defineEmits<{ submit: [appt: NewAppointment, planId?: number]; cancel: [] }>();

// Prefixo único por instância — o formulário pode aparecer mais de uma vez na mesma página
// (criação + edição simultânea na Agenda), então ids fixos colidiriam.
const uid = useId();
const fieldId = (name: string) => `${uid}-${name}`;

function toTimeOnly(date: Date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

const now = new Date();
const form = reactive({
  client: props.initial?.client ?? props.presetClient ?? ('' as number | ''),
  service: props.initial?.service ?? ('' as number | ''),
  package: props.initial?.package ?? props.presetPackage ?? ('' as number | ''),
  professional: '' as number | '',
  date: props.initial ? toDateOnly(new Date(props.initial.startsAt)) : toDateOnly(now),
  startTime: props.initial ? toTimeOnly(new Date(props.initial.startsAt)) : '09:00',
  endTime: props.initial ? toTimeOnly(new Date(props.initial.endsAt)) : '10:00',
  modality: props.initial?.modality ?? ('ONLINE' as AppointmentModality),
  callLink: props.initial?.callLink ?? '',
  price: props.initial?.price ?? 0,
  notes: props.initial?.notes ?? '',
  recurrence: '' as AppointmentRecurrence | '',
  occurrences: 4,
});

const RECURRENCE_LABEL: Record<AppointmentRecurrence, string> = {
  WEEKLY: 'Toda semana',
  BIWEEKLY: 'A cada 2 semanas (quinzenal)',
  MONTHLY: 'Todo mês',
};


// Pacote só faz sentido pro cliente selecionado — reduz erro de "pacote não pertence a este cliente" (validado no Back).
const clientPackages = computed(() => props.packages.filter((p) => p.client === form.client));
// Modelos que o cliente ainda não tem ativos entram no seletor com id negativo (= -id do modelo).
const catalogChoices = computed<Package[]>(() => {
  const client = form.client;
  if (!client) return [];
  return (props.plans ?? [])
    .filter((plan) => !clientPackages.value.some((p) => p.plan === plan.id && p.status === 'ACTIVE' && p.remainingSessions > 0))
    .map((plan) => ({
      id: -plan.id, client, service: plan.service, name: plan.name, totalSessions: plan.totalSessions, totalValue: plan.totalValue,
      status: 'ACTIVE' as const, startDate: '', usedSessions: 0, remainingSessions: plan.totalSessions,
    }));
});
const choices = computed(() => [...clientPackages.value, ...catalogChoices.value]);

// Trocar o cliente invalida o pacote selecionado — nunca manda um pacote que não é mais elegível.
// Em consulta nova, o terapeuta só escolhe o cliente: o pacote ativo dele traz o serviço e o
// valor por sessão (total ÷ sessões); sem pacote, serviço e valor voltam ao vazio.
const autofilledFrom = ref<Package | null>(null);

function usablePackage(clientId: number | '') {
  return props.packages.find(
    (p) => p.client === clientId && p.status === 'ACTIVE' && p.remainingSessions > 0
      && !(p.expirationDate && p.expirationDate < toDateOnly(new Date())),
  );
}

const sessionPrice = (pkg: Package) => (pkg.totalSessions > 0 ? Math.round((pkg.totalValue / pkg.totalSessions) * 100) / 100 : 0);

function applyPackage(pkg: Package | undefined) {
  form.package = pkg?.id ?? '';
  if (pkg) {
    form.service = pkg.service ?? '';
    form.price = sessionPrice(pkg);
  } else if (autofilledFrom.value) {
    // Sem pacote, só desfaz o que o pacote anterior preencheu: serviço e valor digitados à mão ficam.
    form.service = '';
    form.price = 0;
  }
  autofilledFrom.value = pkg ?? null;
}

watch(
  () => form.client,
  () => {
    if (form.package && !clientPackages.value.some((p) => p.id === form.package)) {
      form.package = '';
    }
    // Antes do pacote: depois dele, um serviço ou valor igual ao do histórico anterior seria apagado junto.
    clearHistory();
    if (!props.initial) applyPackage(usablePackage(form.client));
  },
);

// Ao escolher o cliente numa consulta nova, a última sessão dele completa modalidade, link e duração
// (e serviço/valor, se não houver pacote). Campo já preenchido à mão não é sobrescrito.
const lastSession = ref<Appointment | null>(null);
let filled: Partial<typeof form> = {};
const selectedClient = computed(() => props.clients.find((c) => c.id === form.client));

function clearHistory() {
  // Só desfaz o que o histórico preencheu e continua igual: nada de um cliente passa para outro.
  const empty = { service: '', price: 0, modality: 'ONLINE', callLink: '', endTime: '10:00' } as const;
  for (const key of Object.keys(filled) as (keyof typeof empty)[]) {
    if (form[key] === filled[key]) Object.assign(form, { [key]: empty[key] });
  }
  filled = {};
  lastSession.value = null;
}

function fill(values: Partial<typeof form>) {
  Object.assign(form, values);
  Object.assign(filled, values);
}

// Serviço e valor da última sessão, só no que estiver vazio e sem pacote.
async function fillServiceAndPrice() {
  const last = lastSession.value;
  const clientId = form.client;
  if (!last || form.package) return;
  const emptyPrice = !form.price;
  if (!form.service && last.service && props.services.some((s) => s.id === last.service)) fill({ service: last.service });
  await nextTick(); // o watcher de serviço põe o preço de tabela antes: o da sessão vale mais
  if (form.client === clientId && !form.package && emptyPrice && last.price != null) fill({ price: last.price });
}

async function applyHistory(clientId: number) {
  let last: Appointment | undefined;
  try {
    last = await fetchLastAppointment(clientId);
  } catch {
    return; // sem histórico o formulário segue como está
  }
  if (!last || form.client !== clientId) return;
  lastSession.value = last;

  const minutes = Math.round((Date.parse(last.endsAt) - Date.parse(last.startsAt)) / 60000);
  const [hour = 0, minute = 0] = form.startTime.split(':').map(Number);
  const end = hour * 60 + minute + minutes;
  if (form.endTime === '10:00' && minutes > 0 && end < 24 * 60) fill({ endTime: toTimeOnly(new Date(2000, 0, 1, 0, end)) });
  if (form.modality === 'ONLINE' && last.modality) fill({ modality: last.modality });
  await fillServiceAndPrice();
  if (form.client !== clientId) return;
  if (!form.callLink && last.callLink && form.modality !== 'IN_PERSON') fill({ callLink: last.callLink });
}

watch(
  () => form.client,
  (clientId) => {
    if (props.initial) return;
    if (clientId) applyHistory(clientId);
  },
  { immediate: true },
);

// Escolher outro pacote na mão refaz o preenchimento; escolher só o serviço (sem pacote) puxa o preço dele.
watch(
  () => form.package,
  async (id) => {
    if (props.initial) return;
    const pkg = choices.value.find((p) => p.id === id);
    if (pkg && autofilledFrom.value?.id !== pkg.id) applyPackage(pkg);
    // "Nenhum": some o aviso, sai o que o pacote preencheu (o digitado fica) e volta o da última sessão.
    const removed = autofilledFrom.value;
    if (id || !removed) return;
    autofilledFrom.value = null;
    if (form.service === (removed.service ?? '')) form.service = '';
    if (form.price === sessionPrice(removed)) form.price = 0;
    await fillServiceAndPrice();
  },
);
watch(
  () => form.service,
  (id) => {
    if (props.initial || form.package) return;
    const service = props.services.find((s) => s.id === id);
    if (service) form.price = service.price;
  },
);

// Cliente/pacote vindos por link (ou pacotes que chegam depois do formulário abrir).
watch(
  () => props.packages,
  () => {
    if (props.initial || !form.client) return;
    // Modelo já atribuído (ex.: o horário deu conflito depois): passa a usar o pacote do cliente, sem atribuir de novo.
    const assigned = Number(form.package) < 0
      ? clientPackages.value.find((p) => p.plan === -Number(form.package) && p.status === 'ACTIVE') : undefined;
    applyPackage(assigned ?? choices.value.find((p) => p.id === form.package) ?? usablePackage(form.client));
  },
  { immediate: true },
);

const recurrenceMax = computed(() => {
  const pkg = choices.value.find((p) => p.id === form.package);
  return Math.min(52, pkg ? pkg.remainingSessions : 52);
});
// Pacote com 1 sessão restante não comporta série (mínimo de 2); com poucas sessões, o total acompanha o saldo.
watch(recurrenceMax, (max) => {
  if (max < 2) form.recurrence = '';
  else if (form.occurrences > max) form.occurrences = max;
});

// Link da chamada só se aplica a ONLINE/HYBRID — some ao trocar a modalidade,
// senão um valor digitado antes ficaria escondido mas ainda seria enviado.
watch(
  () => form.modality,
  (modality) => {
    if (modality !== 'ONLINE' && modality !== 'HYBRID') form.callLink = '';
  },
);

const showProfessionalField = computed(() => !props.initial && props.role === 'ADMIN');
// Depois do início do atendimento só observações e valor mudam (o Back recusa o resto).
const restricted = computed(() => ['IN_PROGRESS', 'COMPLETED', 'NO_SHOW'].includes(props.initial?.status ?? ''));

const todayDateOnly = toDateOnly(now);
const submitted = ref(false);
const validationError = computed(() => {
  if (!form.client) return 'Selecione um cliente.';
  if (showProfessionalField.value && !form.professional) return 'Selecione o profissional.';
  if (!form.date) return 'Informe a data da consulta.';
  if (!form.startTime || !form.endTime) return 'Informe o horário de início e fim.';
  if (form.endTime <= form.startTime) return 'O horário final precisa ser depois do inicial.';
  if (!props.initial && form.date < todayDateOnly) return 'A data não pode estar no passado.';
  if (form.price < 0) return 'O valor não pode ser negativo.';
  if (form.recurrence && (!Number.isInteger(form.occurrences) || form.occurrences < 2 || form.occurrences > recurrenceMax.value)) {
    return `O total de consultas deve ficar entre 2 e ${recurrenceMax.value}.`;
  }
  if (form.callLink && !/^https?:\/\//i.test(form.callLink)) return 'O link da chamada precisa começar com http:// ou https://.';
  return null;
});

const formError = computed(() => (submitted.value ? validationError.value : null));

function handleSubmit() {
  submitted.value = true;
  if (validationError.value) return;

  const payload: NewAppointment = {
    client: form.client as number,
    service: form.service || null,
    startsAt: new Date(`${form.date}T${form.startTime}:00`).toISOString(),
    endsAt: new Date(`${form.date}T${form.endTime}:00`).toISOString(),
    modality: form.modality,
    callLink: form.callLink,
    price: form.price,
    notes: form.notes,
  };

  if (!props.initial && form.recurrence) {
    payload.recurrence = form.recurrence;
    payload.occurrences = form.occurrences;
  }

  // Só reenvia o pacote se ele realmente mudou. Em edição, incluir a chave mesmo sem
  // mudança faz o Back revalidar contra o pacote já vinculado (apps/appointments/
  // services.py::update_appointment usa `"package" in serializer.validated_data`),
  // o que falha se esse pacote esgotou depois que a consulta foi criada.
  const initialPackage = props.initial?.package ?? '';
  const planId = Number(form.package) < 0 ? -Number(form.package) : undefined;
  if (!props.initial || form.package !== initialPackage) {
    payload.package = planId ? null : form.package || null;
  }

  if (showProfessionalField.value) {
    payload.professional = form.professional as number;
  }

  emit('submit', payload, planId);
}
</script>

<template>
  <form class="space-y-3" novalidate @submit.prevent="handleSubmit">
    <div class="flex flex-wrap gap-3">
      <div>
        <label :for="fieldId('client')" :class="labelClass">Cliente</label>
        <select
          :id="fieldId('client')"
          v-model="form.client"
          required
          :disabled="restricted"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600 disabled:opacity-60"
        >
          <option value="" disabled>Selecione…</option>
          <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </div>
      <div>
        <label :for="fieldId('service')" :class="labelClass">Serviço (opcional)</label>
        <select
          :id="fieldId('service')"
          v-model="form.service"
          :disabled="restricted"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600 disabled:opacity-60"
        >
          <option value="">Nenhum</option>
          <option v-for="s in services" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </div>
      <div>
        <label :for="fieldId('package')" :class="labelClass">Pacote (opcional)</label>
        <select
          :id="fieldId('package')"
          v-model="form.package"
          :disabled="!form.client || restricted"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="">Nenhum</option>
          <option v-for="p in choices" :key="p.id" :value="p.id">{{ p.name }} ({{ p.remainingSessions }} {{ p.id < 0 ? 'sessões' : 'restantes' }})</option>
        </select>
      </div>
      <div v-if="showProfessionalField">
        <label :for="fieldId('professional')" :class="labelClass">Profissional</label>
        <select
          :id="fieldId('professional')"
          v-model="form.professional"
          required
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        >
          <option value="" disabled>Selecione…</option>
          <option v-for="p in professionals" :key="p.id" :value="p.id">{{ p.fullName }}</option>
        </select>
      </div>
      <div>
        <label :for="fieldId('modality')" :class="labelClass">Modalidade</label>
        <select
          :id="fieldId('modality')"
          v-model="form.modality"
          :disabled="restricted"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600 disabled:opacity-60"
        >
          <option v-for="(label, value) in APPOINTMENT_MODALITY_LABEL" :key="value" :value="value">{{ label }}</option>
        </select>
      </div>
    </div>

    <div v-if="!initial && selectedClient" class="rounded-md bg-surface-sunken px-4 py-3 text-body-sm">
      <p class="text-text">
        <span class="font-semibold">{{ selectedClient.name }}</span>
        · {{ selectedClient.email }}<template v-if="selectedClient.phone"> · {{ selectedClient.phone }}</template>
      </p>
      <p v-if="selectedClient.administrativeNotes" class="text-text-muted">{{ selectedClient.administrativeNotes }}</p>
      <p v-if="lastSession" class="text-text-muted">
        Campos completados com base na sessão mais recente, de {{ formatDate(lastSession.startsAt) }}. Pode ajustar.
      </p>
    </div>

    <div class="flex flex-wrap gap-3">
      <div>
        <label :for="fieldId('date')" :class="labelClass">Data</label>
        <input
          :id="fieldId('date')"
          v-model="form.date"
          type="date"
          :min="!initial ? todayDateOnly : undefined"
          required
          :disabled="restricted"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        />
      </div>
      <div>
        <label :for="fieldId('start')" :class="labelClass">Início</label>
        <input
          :id="fieldId('start')"
          v-model="form.startTime"
          type="time"
          required
          :disabled="restricted"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        />
      </div>
      <div>
        <label :for="fieldId('end')" :class="labelClass">Fim</label>
        <input
          :id="fieldId('end')"
          v-model="form.endTime"
          type="time"
          required
          :disabled="restricted"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        />
      </div>
      <div>
        <label :for="fieldId('price')" :class="labelClass">Valor (R$)</label>
        <input
          :id="fieldId('price')"
          v-model.number="form.price"
          type="number"
          min="0"
          step="0.01"
          class="h-10 w-32 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        />
      </div>
    </div>

    <div v-if="!initial" class="flex flex-wrap items-end gap-3">
      <div>
        <label :for="fieldId('recurrence')" :class="labelClass">Repetir</label>
        <select
          :id="fieldId('recurrence')"
          v-model="form.recurrence"
          :disabled="recurrenceMax < 2"
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="">Não repete</option>
          <option v-for="(label, value) in RECURRENCE_LABEL" :key="value" :value="value">{{ label }}</option>
        </select>
      </div>
      <div v-if="form.recurrence">
        <label :for="fieldId('occurrences')" :class="labelClass">Total de consultas</label>
        <input
          :id="fieldId('occurrences')"
          v-model.number="form.occurrences"
          type="number"
          min="2"
          :max="recurrenceMax"
          class="h-10 w-28 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        />
      </div>
      <p v-if="recurrenceMax < 2" class="pb-2 text-body-sm text-text-muted">
        O pacote escolhido tem só 1 sessão restante: não dá para repetir a consulta.
      </p>
      <p v-else-if="form.recurrence" class="pb-2 text-body-sm text-text-muted">
        Mesmo dia da semana e horário, contando esta consulta.
      </p>
    </div>
    <p v-if="restricted" class="rounded-md bg-surface-sunken px-3 py-2 text-body-sm text-text-muted">
      {{ initial?.status === 'NO_SHOW' ? 'A consulta foi registrada como falta' : 'O atendimento já começou' }}: horário, cliente, serviço e pacote não mudam mais. Você pode ajustar o valor e as observações.
    </p>
    <p v-if="!initial && autofilledFrom" class="text-body-sm text-text-muted">
      Serviço e valor preenchidos pelo pacote “{{ autofilledFrom.name }}” — pode ajustar.
    </p>

    <div v-if="form.modality === 'ONLINE' || form.modality === 'HYBRID'">
      <label :for="fieldId('call-link')" :class="labelClass">Link da chamada</label>
      <input
        :maxlength="LIMITS.url"
        :id="fieldId('call-link')"
        v-model="form.callLink"
        type="url"
        placeholder="https://..."
        :class="inputClass"
      />
    </div>

    <div>
      <label :for="fieldId('notes')" :class="labelClass">Observações operacionais</label>
      <textarea
        :maxlength="LIMITS.notes"
        :id="fieldId('notes')"
        v-model="form.notes"
        rows="2"
        class="w-full rounded-md border border-border bg-surface px-3 py-2 text-body text-text focus-visible:border-primary-600"
      />
      <FieldCount :value="form.notes" :max="LIMITS.notes" />
    </div>

    <p v-if="formError" role="alert" class="text-body-sm text-error">{{ formError }}</p>

    <div class="flex gap-2">
      <Button type="submit" size="md" :loading="saving">Salvar</Button>
      <Button type="button" size="md" variant="ghost" @click="emit('cancel')">Cancelar</Button>
    </div>
  </form>
</template>
