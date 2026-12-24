import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import { toQuery } from '@/lib/query';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { Notification } from '@/types/notification';
import { useAction, useLoadState } from './useRequestState';

export function useNotifications() {
  const notifications = ref<Notification[]>([]);
  const pagination = ref<PaginatedEnvelope<Notification>['pagination'] | null>(null);
  const list = useLoadState();
  const actionError = ref<string | null>(null);
  const markOne = useAction('Não foi possível marcar como lida. Tente novamente.', actionError);
  const markAll = useAction('Não foi possível marcar todas como lidas. Tente novamente.', actionError);

  const load = (page = 1) =>
    list.run(
      () => backApi<PaginatedEnvelope<Notification>>(`/api/v1/notifications?${toQuery({ page, per_page: 10 })}`),
      (res) => {
        notifications.value = res.data;
        pagination.value = res.pagination;
      },
      'Não foi possível carregar as notificações. Tente novamente em instantes.',
    );

  async function markAsRead(id: number) {
    const res = await markOne.run(
      () => backApi<ApiEnvelope<Notification>>(`/api/v1/notifications/${id}/read`, { method: 'PATCH' }),
      id,
    );
    if (!res) return;
    const index = notifications.value.findIndex((n) => n.id === id);
    if (index !== -1) notifications.value[index] = res.data;
  }

  async function markAllAsRead() {
    const done = await markAll.run(() => backApi<void>('/api/v1/notifications/read-all', { method: 'PATCH' }));
    if (done === null) return;
    const now = new Date().toISOString();
    notifications.value.forEach((n) => {
      n.readAt = n.readAt ?? now;
    });
  }

  return {
    notifications,
    pagination,
    loading: list.loading,
    showLoading: list.showLoading,
    error: list.error,
    actionError,
    markingAllRead: markAll.pending,
    markingId: markOne.pendingId,
    load,
    markAsRead,
    markAllAsRead,
  };
}
