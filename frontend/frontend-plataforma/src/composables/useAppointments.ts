import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { ApiError } from '@/services/api/errors';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { Appointment, AppointmentAction, AppointmentPatch, AppointmentStatus, NewAppointment } from '@/types/appointment';
import { startOfMonth, endOfMonth } from '@/lib/datetime';

const STATUS_AFTER_ACTION: Record<AppointmentAction, AppointmentStatus> = {
  confirm: 'CONFIRMED',
  cancel: 'CANCELLED',
  complete: 'COMPLETED',
  start: 'IN_PROGRESS',
  reopen: 'PENDING',
  'no-show': 'NO_SHOW',
};

// O Back serializa price como string decimal (ou null), igual em Services/Packages/Payments.
function parsePrice(appt: Appointment): Appointment {
  return { ...appt, price: appt.price != null ? Number(appt.price) : undefined };
}

function toWirePrice<T extends { price?: number }>(input: T) {
  return { ...input, price: input.price != null ? input.price.toFixed(2) : undefined };
}

/**
 * O Back devolve o conflito de horário/pacote como ValidationError
 * (ex.: {"starts_at": "Já existe um agendamento..."}), reformatado pelo
 * handler RFC 9457 em `detail: "starts_at: <mensagem>"` — já legível o
 * bastante pra mostrar direto, sem inventar tradução própria.
 */
function appointmentErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.message ? error.message : fallback;
}

export interface AppointmentsQuery {
  /** Mês exibido no calendário (1-12) — refeito a cada troca de página do v-calendar. */
  year: number;
  month: number;
  /** status/client são suportados pelo filterset_fields real do Back — vão na query. */
  status?: AppointmentStatus;
  client?: number;
}

/** Busca todas as páginas do mês exibido — nunca descarta agendamentos silenciosamente além da 1ª página. */
function fetchAppointmentsForMonth(params: AppointmentsQuery): Promise<Appointment[]> {
  const month = new Date(params.year, params.month - 1, 1);
  const query = new URLSearchParams({ starts_from: startOfMonth(month), starts_to: endOfMonth(month) });
  if (params.status) query.set('status', params.status);
  if (params.client) query.set('client', String(params.client));
  return fetchAllAppointments(query);
}

/** Todos os atendimentos entre duas datas (YYYY-MM-DD, inclusive). */
export function fetchAppointmentsBetween(from: string, to: string): Promise<Appointment[]> {
  return fetchAllAppointments(new URLSearchParams({ starts_from: from, starts_to: to }));
}

/** Última sessão do cliente que valeu (ignora canceladas/recusadas): base para preencher a próxima. */
export async function fetchLastAppointment(clientId: number): Promise<Appointment | undefined> {
  const query = new URLSearchParams({ client: String(clientId), ordering: '-starts_at', per_page: '10' });
  const res = await backApi<PaginatedEnvelope<Appointment>>(`/api/v1/appointments?${query}`);
  const last = res.data.find((a) => a.status !== 'CANCELLED' && a.status !== 'DECLINED');
  return last && parsePrice(last);
}

async function fetchAllAppointments(query: URLSearchParams): Promise<Appointment[]> {
  query.set('per_page', '100');
  const all: Appointment[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    query.set('page', String(page));
    const res = await backApi<PaginatedEnvelope<Appointment>>(`/api/v1/appointments?${query}`);
    all.push(...res.data.map(parsePrice));
    totalPages = res.pagination.total_pages;
    page += 1;
  } while (page <= totalPages);
  return all;
}

export function useAppointments() {
  const appointments = ref<Appointment[]>([]);
  const loading = ref(false);
  // Loading só aparece após 300ms, pra não piscar em respostas rápidas (components.md).
  const showLoading = ref(false);
  const error = ref<string | null>(null);
  const actionError = ref<string | null>(null);
  const pendingActionId = ref<number | null>(null);
  const saving = ref(false);
  const saveError = ref<string | null>(null);

  // Cargas se sobrepõem (troca de mês, filtro, atualização a cada 30 s): só a mais recente vale,
  // senão uma resposta lenta do mês anterior sobrescreve o mês que a tela já mostra. Uma escrita
  // (criar, editar, mudar status) também invalida as cargas em voo: elas trariam o estado anterior.
  let loadVersion = 0;

  async function load(params: AppointmentsQuery) {
    const version = ++loadVersion;
    loading.value = true;
    error.value = null;
    const delayTimer = setTimeout(() => {
      if (loading.value && version === loadVersion) showLoading.value = true;
    }, 300);

    try {
      const loaded = await fetchAppointmentsForMonth(params);
      if (version === loadVersion) appointments.value = loaded;
    } catch {
      if (version === loadVersion) error.value = 'Não foi possível carregar a agenda. Tente novamente em instantes.';
    } finally {
      clearTimeout(delayTimer);
      if (version === loadVersion) {
        loading.value = false;
        showLoading.value = false;
      }
    }
  }

  async function updateStatus(id: number, action: AppointmentAction) {
    actionError.value = null;
    pendingActionId.value = id;
    try {
      await backApi<void>(`/api/v1/appointments/${id}/${action}`, { method: 'PATCH' });
      loadVersion += 1;
      const target = appointments.value.find((a) => a.id === id);
      if (target) target.status = STATUS_AFTER_ACTION[action];
      return true;
    } catch (err) {
      // 400/403 trazem a causa em português (transição inválida, sem permissão).
      const known = err instanceof ApiError && (err.status === 400 || err.status === 403);
      actionError.value = known ? err.message : 'Não foi possível atualizar o agendamento. Tente novamente.';
      return false;
    } finally {
      pendingActionId.value = null;
    }
  }

  async function create(appt: NewAppointment) {
    saveError.value = null;
    saving.value = true;
    try {
      const res = await backApi<ApiEnvelope<Appointment>>('/api/v1/appointments', {
        method: 'POST',
        body: JSON.stringify(toWirePrice(appt)),
      });
      loadVersion += 1;
      appointments.value.push(parsePrice(res.data));
      return true;
    } catch (err) {
      saveError.value = appointmentErrorMessage(err, 'Não foi possível criar o agendamento. Tente novamente.');
      return false;
    } finally {
      saving.value = false;
    }
  }

  async function update(id: number, patch: AppointmentPatch) {
    saveError.value = null;
    saving.value = true;
    try {
      const res = await backApi<ApiEnvelope<Appointment>>(`/api/v1/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(toWirePrice(patch)),
      });
      loadVersion += 1;
      const index = appointments.value.findIndex((a) => a.id === id);
      if (index !== -1) appointments.value[index] = parsePrice(res.data);
      return true;
    } catch (err) {
      saveError.value = appointmentErrorMessage(err, 'Não foi possível salvar o agendamento. Tente novamente.');
      return false;
    } finally {
      saving.value = false;
    }
  }

  return { appointments, loading, showLoading, error, actionError, pendingActionId, saving, saveError, load, updateStatus, create, update };
}
