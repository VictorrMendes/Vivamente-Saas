import { computed, ref } from 'vue';
import { backApi } from '@/services/api/client';
import { toQuery } from '@/lib/query';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { NewPayment, Payment, PaymentBalance, PaymentPatch, PaymentStatus } from '@/types/payment';
import { useAction, useLoadState } from './useRequestState';

// O Back serializa amount como string decimal, igual price em Services.
function parseAmount(payment: Payment): Payment {
  return { ...payment, amount: Number(payment.amount) };
}

function toWireAmount<T extends { amount?: number }>(input: T) {
  return { ...input, amount: input.amount != null ? input.amount.toFixed(2) : undefined };
}

interface PaymentsQuery {
  page?: number;
  client?: number;
  status?: PaymentStatus;
}

export function usePayments() {
  const payments = ref<Payment[]>([]);
  const pagination = ref<PaginatedEnvelope<Payment>['pagination'] | null>(null);
  const list = useLoadState();
  const balanceState = useLoadState();
  const balance = ref<PaymentBalance | null>(null);
  // Criar, editar, mudar o status e excluir mostram o erro no mesmo lugar.
  const saveError = ref<string | null>(null);
  const save = useAction('Não foi possível salvar o pagamento. Tente novamente.', saveError);
  const statusChange = useAction('Não foi possível atualizar o status do pagamento. Tente novamente.', saveError);
  const edit = useAction('Não foi possível salvar o pagamento. Tente novamente.', saveError);
  const removal = useAction('Não foi possível excluir o pagamento. Tente novamente.', saveError);

  // client/status são suportados pelo filterset_fields real do PaymentViewSet — vão na query, não são filtrados no front.
  const load = (params: PaymentsQuery = {}) =>
    list.run(
      () => backApi<PaginatedEnvelope<Payment>>(
        `/api/v1/payments?${toQuery({ page: params.page ?? 1, per_page: 10, client: params.client, status: params.status })}`,
      ),
      (res) => {
        payments.value = res.data.map(parseAmount);
        pagination.value = res.pagination;
      },
      'Não foi possível carregar os pagamentos. Tente novamente em instantes.',
    );

  const loadBalance = (month: string) =>
    balanceState.run(
      () => backApi<ApiEnvelope<PaymentBalance>>(`/api/v1/payments/balance?month=${month}`),
      (res) => {
        balance.value = {
          ...res.data,
          receivedTotal: Number(res.data.receivedTotal),
          pendingTotal: Number(res.data.pendingTotal),
        };
      },
      'Não foi possível carregar o resumo do mês.',
    );

  async function create(payment: NewPayment) {
    const res = await save.run(() =>
      backApi<ApiEnvelope<Payment>>('/api/v1/payments', { method: 'POST', body: JSON.stringify(toWireAmount(payment)) }),
    );
    if (!res) return false;
    payments.value.push(parseAmount(res.data));
    return true;
  }

  function replaceInList(updated: Payment) {
    const index = payments.value.findIndex((p) => p.id === updated.id);
    if (index !== -1) payments.value[index] = parseAmount(updated);
  }

  async function updateStatus(id: number, status: PaymentStatus) {
    const res = await statusChange.run(
      () => backApi<ApiEnvelope<Payment>>(`/api/v1/payments/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
      id,
    );
    if (!res) return false;
    replaceInList(res.data);
    return true;
  }

  async function update(id: number, patch: PaymentPatch) {
    const res = await edit.run(
      () => backApi<ApiEnvelope<Payment>>(`/api/v1/payments/${id}`, { method: 'PATCH', body: JSON.stringify(toWireAmount(patch)) }),
      id,
    );
    if (!res) return false;
    replaceInList(res.data);
    return true;
  }

  async function remove(id: number) {
    const removed = await removal.run(() => backApi<void>(`/api/v1/payments/${id}`, { method: 'DELETE' }), id);
    if (removed !== null) payments.value = payments.value.filter((p) => p.id !== id);
  }

  return {
    payments,
    loading: list.loading,
    showLoading: list.showLoading,
    error: list.error,
    saving: save.pending,
    saveError,
    // O botão de um pagamento fica ocupado tanto ao mudar o status quanto ao editar.
    updatingId: computed(() => statusChange.pendingId.value ?? edit.pendingId.value),
    removingId: removal.pendingId,
    balance,
    balanceLoading: balanceState.loading,
    balanceError: balanceState.error,
    pagination,
    load,
    create,
    update,
    updateStatus,
    loadBalance,
    remove,
  };
}
