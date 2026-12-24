<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { MoreHorizontal, Plus } from '@lucide/vue';
import { usePayments } from '@/composables/usePayments';
import { useClientOptions } from '@/composables/useClientOptions';
import { formatCurrency } from '@/lib/currency';
import { formatDate, formatDateTime, startOfMonth, toDateOnly } from '@/lib/datetime';
import { PAYMENT_STATUS_LABEL } from '@/constants/paymentStatus';
import type { NewPayment, Payment, PaymentStatus } from '@/types/payment';
import Button from '@/components/ui/Button.vue';
import Skeleton from '@/components/ui/Skeleton.vue';
import Pagination from '@/components/ui/Pagination.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import { labelClass } from '@/constants/formClasses';

const route = useRoute();
const {
  payments,
  pagination,
  showLoading,
  error,
  saving,
  saveError,
  updatingId,
  removingId,
  balance,
  balanceLoading,
  balanceError,
  load,
  create,
  update,
  updateStatus,
  loadBalance,
  remove,
} = usePayments();
const { clients, clientName, load: loadClients } = useClientOptions();

const page = ref(1);
const filterClient = ref<number | ''>('');
const filterStatus = ref<PaymentStatus | ''>('');

function fetchPayments() {
  load({ page: page.value, client: filterClient.value || undefined, status: filterStatus.value || undefined });
}
watch([filterClient, filterStatus], () => {
  page.value = 1;
  fetchPayments();
});
function changePage(next: number) {
  page.value = next;
  fetchPayments();
}

const presetClient = route.query.client ? Number(route.query.client) : undefined;
const showNewForm = ref(Boolean(presetClient) || route.query.new === '1');
const newPayment = reactive<{ client: number | ''; amount: number; dueDate: string }>({
  client: presetClient ?? '',
  amount: 0,
  dueDate: '',
});
const formError = ref<string | null>(null);

function validate(): string | null {
  if (!newPayment.client) return 'Selecione um cliente.';
  if (!(newPayment.amount > 0)) return 'Informe um valor maior que zero.';
  if (!newPayment.dueDate) return 'Informe a data de vencimento.';
  return null;
}

async function handleCreate() {
  formError.value = validate();
  if (formError.value) return;
  const payload: NewPayment = {
    client: newPayment.client as number,
    amount: Number(newPayment.amount),
    dueDate: newPayment.dueDate,
  };
  const ok = await create(payload);
  if (ok) {
    showNewForm.value = false;
    Object.assign(newPayment, { client: '', amount: 0, dueDate: '' });
    fetchPayments();
    loadBalance(balanceMonth.value);
  }
}

const editingId = ref<number | null>(null);
const editAmount = ref(0);
const editDueDate = ref('');
const editError = ref<string | null>(null);

function startEdit(payment: Payment) {
  editingId.value = payment.id;
  editAmount.value = payment.amount;
  editDueDate.value = payment.dueDate;
  editError.value = null;
}

async function handleSaveEdit(id: number) {
  if (!(editAmount.value > 0)) {
    editError.value = 'Informe um valor maior que zero.';
    return;
  }
  if (!editDueDate.value) {
    editError.value = 'Informe a data de vencimento.';
    return;
  }
  const ok = await update(id, { amount: editAmount.value, dueDate: editDueDate.value });
  if (ok) {
    editingId.value = null;
    loadBalance(balanceMonth.value);
  }
}

async function handleUpdateStatus(id: number, status: PaymentStatus) {
  const ok = await updateStatus(id, status);
  if (ok) loadBalance(balanceMonth.value);
}

const deleteTargetId = ref<number | null>(null);
async function handleDeleteConfirmed() {
  if (deleteTargetId.value != null) {
    await remove(deleteTargetId.value);
    loadBalance(balanceMonth.value);
  }
  deleteTargetId.value = null;
}

const balanceMonth = ref(startOfMonth(new Date()).slice(0, 7));
watch(balanceMonth, (month) => loadBalance(month), { immediate: false });

const receiptId = ref<number | null>(null);
const receiptPayment = computed(() => payments.value.find((p) => p.id === receiptId.value) ?? null);
function printReceipt() {
  window.print();
}

const STATUS_TABS: { value: PaymentStatus | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'PAID', label: 'Pagos' },
  { value: 'CANCELLED', label: 'Cancelados' },
];

const monthName = computed(() => new Date(`${balanceMonth.value}-01T00:00:00`).toLocaleDateString('pt-BR', { month: 'long' }));
const receivedShare = computed(() => {
  const total = (balance.value?.receivedTotal ?? 0) + (balance.value?.pendingTotal ?? 0);
  return total ? Math.round(((balance.value?.receivedTotal ?? 0) / total) * 100) : 0;
});

const today = toDateOnly(new Date());
function situation(payment: Payment) {
  if (payment.status === 'PENDING' && payment.dueDate < today) return { label: 'Atrasado', dot: 'bg-error', text: 'text-error' };
  const dot = { PENDING: 'bg-warning', PAID: 'bg-success', CANCELLED: 'bg-border-strong' }[payment.status];
  return { label: PAYMENT_STATUS_LABEL[payment.status], dot, text: 'text-text' };
}
const dueDay = (date: string) => date.slice(8, 10);
const dueMonth = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');

function closeMenu(event: Event) {
  (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open');
}

onMounted(() => {
  fetchPayments();
  loadClients();
  loadBalance(balanceMonth.value);
});
</script>

<template>
  <div>
    <header class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-display text-h3 text-text">Financeiro</h1>
      <Button variant="primary" @click="showNewForm = !showNewForm">
        <template v-if="showNewForm">Cancelar</template>
        <template v-else><Plus :size="16" aria-hidden="true" /> Novo pagamento</template>
      </Button>
    </header>

    <section aria-label="Resumo do mês" class="mt-6 border-y border-border-strong py-6">
      <div class="flex items-center justify-between gap-3">
        <p class="text-body-sm text-text-muted">Recebido em {{ monthName }}</p>
        <label class="sr-only" for="balance-month">Mês do resumo</label>
        <input
          id="balance-month"
          v-model="balanceMonth"
          type="month"
          class="h-10 rounded-md border border-border bg-transparent px-3 text-body-sm text-text focus-visible:border-primary-600"
        />
      </div>
      <p v-if="balanceError" role="alert" class="mt-2 text-body-sm text-error">{{ balanceError }}</p>
      <div v-else-if="balanceLoading" class="mt-2"><Skeleton variant="card" /></div>
      <template v-else-if="balance">
        <div class="mt-2 flex flex-wrap items-end justify-between gap-4">
          <p class="font-display text-h1 tabular-nums text-text">{{ formatCurrency(balance.receivedTotal) }}</p>
          <p class="text-right text-body-sm text-text-muted">
            <span class="block font-display text-h4 tabular-nums text-warning">{{ formatCurrency(balance.pendingTotal) }}</span>
            a receber em {{ balance.pendingCount }} pagamento(s)
          </p>
        </div>
        <div class="mt-4 flex h-2 overflow-hidden rounded-pill bg-warning-bg" role="img" :aria-label="`${receivedShare}% recebido`">
          <span class="bg-primary-600" :style="{ width: `${receivedShare}%` }" />
        </div>
        <p class="mt-2 text-caption text-text-muted">
          {{ receivedShare }}% recebido · {{ balance.receivedCount }} pagamento(s) quitado(s) · {{ balance.sessionsCount }} lançamento(s) no mês
        </p>
      </template>
    </section>

    <div class="mt-6 flex flex-wrap items-center justify-between gap-4">
      <div role="group" aria-label="Status" class="flex gap-6">
        <button
          v-for="tab in STATUS_TABS"
          :key="tab.value"
          type="button"
          :aria-pressed="filterStatus === tab.value"
          class="h-10 border-b-2 text-body-sm font-medium"
          :class="filterStatus === tab.value ? 'border-primary-600 text-text' : 'border-transparent text-text-muted hover:text-text'"
          @click="filterStatus = tab.value"
        >
          {{ tab.label }}
        </button>
      </div>
      <label for="filter-pay-client" class="sr-only">Cliente</label>
      <select
        id="filter-pay-client"
        v-model="filterClient"
        class="h-10 rounded-md border border-border bg-transparent px-3 text-body-sm text-text focus-visible:border-primary-600"
      >
        <option value="">Todos os clientes</option>
        <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
      </select>
    </div>

    <form
      v-if="showNewForm"
      class="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4"
      novalidate
      @submit.prevent="handleCreate"
    >
      <div>
        <label for="pay-client" :class="labelClass">Cliente</label>
        <select
          id="pay-client"
          v-model="newPayment.client"
          required
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        >
          <option value="" disabled>Selecione…</option>
          <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </div>
      <div>
        <label for="pay-amount" :class="labelClass">Valor</label>
        <input
          id="pay-amount"
          v-model.number="newPayment.amount"
          type="number"
          min="0.01"
          step="0.01"
          required
          class="h-10 w-32 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        />
      </div>
      <div>
        <label for="pay-due" :class="labelClass">Vencimento</label>
        <input
          id="pay-due"
          v-model="newPayment.dueDate"
          type="date"
          required
          class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
        />
      </div>
      <Button type="submit" :loading="saving">Salvar</Button>
    </form>
    <p v-if="formError || saveError" role="alert" class="mt-2 text-body-sm text-error">{{ formError || saveError }}</p>

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
      {{ error }}
    </p>

    <div v-else-if="showLoading" class="mt-4 space-y-3" aria-busy="true">
      <Skeleton v-for="n in 4" :key="n" variant="card" />
    </div>

    <template v-else>
      <p v-if="payments.length === 0" class="mt-6 text-body-sm text-text-muted">Nenhum pagamento encontrado.</p>

      <ul v-else class="mt-2 divide-y divide-border rounded-lg bg-surface px-4">
        <li v-for="payment in payments" :key="payment.id" class="py-3">
          <div v-if="editingId === payment.id" class="flex flex-wrap items-end gap-3">
            <div>
              <label :for="`edit-amount-${payment.id}`" :class="labelClass">
                Valor
              </label>
              <input
                :id="`edit-amount-${payment.id}`"
                v-model.number="editAmount"
                type="number"
                min="0.01"
                step="0.01"
                class="h-10 w-32 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
              />
            </div>
            <div>
              <label :for="`edit-due-${payment.id}`" :class="labelClass">
                Vencimento
              </label>
              <input
                :id="`edit-due-${payment.id}`"
                v-model="editDueDate"
                type="date"
                class="h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600"
              />
            </div>
            <Button size="sm" :loading="updatingId === payment.id" @click="handleSaveEdit(payment.id)">Salvar</Button>
            <Button size="sm" variant="ghost" @click="editingId = null">Cancelar</Button>
            <p v-if="editError" role="alert" class="w-full text-body-sm text-error">{{ editError }}</p>
          </div>
          <div v-else class="grid grid-cols-[3rem_1fr_auto] items-center gap-x-4 gap-y-2 md:grid-cols-[3rem_1fr_8rem_8rem_14rem]">
            <p class="text-center leading-none" :title="`Vence em ${formatDate(payment.dueDate)}`">
              <span class="block font-display text-h4 tabular-nums text-text">{{ dueDay(payment.dueDate) }}</span>
              <span class="text-label uppercase tracking-label text-text-muted">{{ dueMonth(payment.dueDate) }}</span>
              <span class="sr-only">Vence em {{ formatDate(payment.dueDate) }}</span>
            </p>
            <div class="min-w-0">
              <p class="truncate font-medium text-text">{{ clientName(payment.client) }}</p>
              <p v-if="payment.receiptNumber" class="text-caption text-text-muted">Recibo {{ payment.receiptNumber }}</p>
            </div>
            <p class="order-last col-start-2 flex items-center gap-2 text-body-sm md:order-none md:col-start-auto" :class="situation(payment).text">
              <span class="h-2 w-2 shrink-0 rounded-pill" :class="situation(payment).dot" aria-hidden="true" />
              {{ situation(payment).label }}
            </p>
            <p class="text-right font-display text-h5 tabular-nums" :class="payment.status === 'CANCELLED' ? 'text-text-muted line-through' : 'text-text'">
              {{ formatCurrency(payment.amount) }}
            </p>
            <div class="col-span-3 flex items-center justify-end gap-2 md:col-span-1">
              <Button
                v-if="payment.status === 'PENDING'"
                variant="ghost"
                size="sm"
                class="border border-border-strong"
                :loading="updatingId === payment.id"
                @click="handleUpdateStatus(payment.id, 'PAID')"
              >
                Marcar como pago
              </Button>
              <Button
                v-if="payment.status === 'PAID'"
                variant="link"
                size="sm"
                @click="receiptId = receiptId === payment.id ? null : payment.id"
              >
                {{ receiptId === payment.id ? 'Fechar recibo' : 'Ver recibo' }}
              </Button>
              <details class="relative">
                <summary
                  class="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken"
                  :aria-label="`Mais ações do pagamento de ${clientName(payment.client)}`"
                >
                  <MoreHorizontal :size="18" aria-hidden="true" />
                </summary>
                <div class="absolute right-0 z-20 mt-1 w-48 rounded-lg border border-border bg-surface p-2 shadow-lg">
                  <template v-if="payment.status === 'PENDING'">
                    <button type="button" class="w-full rounded-md px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken" @click="startEdit(payment); closeMenu($event)">Editar</button>
                    <button type="button" class="w-full rounded-md px-3 py-2 text-left text-body-sm text-text hover:bg-surface-sunken" @click="handleUpdateStatus(payment.id, 'CANCELLED'); closeMenu($event)">Cancelar cobrança</button>
                  </template>
                  <button type="button" :disabled="removingId === payment.id" class="w-full rounded-md px-3 py-2 text-left text-body-sm text-error hover:bg-surface-sunken" @click="deleteTargetId = payment.id; closeMenu($event)">Excluir</button>
                </div>
              </details>
            </div>
          </div>

          <div
            v-if="receiptId === payment.id && receiptPayment"
            id="receipt-print-area"
            class="mt-4 rounded-md border border-border-strong bg-surface-sunken p-4"
          >
            <p class="font-display text-h6 text-text">Recibo {{ receiptPayment.receiptNumber }}</p>
            <dl class="mt-2 space-y-1 text-body-sm">
              <div class="flex justify-between gap-4"><dt class="text-text-muted">Cliente</dt><dd class="text-text">{{ clientName(receiptPayment.client) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-text-muted">Valor</dt><dd class="text-text">{{ formatCurrency(receiptPayment.amount) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-text-muted">Pago em</dt><dd class="text-text">{{ receiptPayment.paidAt ? formatDateTime(receiptPayment.paidAt) : '—' }}</dd></div>
            </dl>
            <Button class="mt-3 print:hidden" size="sm" variant="secondary" @click="printReceipt">Imprimir</Button>
          </div>
        </li>
      </ul>

      <Pagination v-if="pagination" :page="pagination.page" :total-pages="pagination.total_pages" @change="changePage" />
    </template>

    <ConfirmDialog
      :open="deleteTargetId !== null"
      title="Excluir pagamento"
      description="Essa ação não pode ser desfeita."
      @update:open="(v) => { if (!v) deleteTargetId = null; }"
      @confirm="handleDeleteConfirmed"
    />
  </div>
</template>

<style>
/* Impressão do recibo isolada — o resto da página (nav, filtros, lista) some,
   só #receipt-print-area vai pro papel. Não pode ser `scoped`: precisa alcançar
   elementos fora deste componente (layout/nav). */
@media print {
  body * {
    visibility: hidden;
  }
  #receipt-print-area,
  #receipt-print-area * {
    visibility: visible;
  }
  #receipt-print-area {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
  }
}
</style>
