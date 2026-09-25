import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import type { ApiEnvelope } from '@/types/api';
import type { DashboardMetrics } from '@/types/dashboard';
import { useLoadState } from './useRequestState';

// pending_payments.total e monthly_summary.received_total vêm como string decimal (Decimal serializado).
function parseMetrics(metrics: DashboardMetrics): DashboardMetrics {
  return {
    ...metrics,
    pendingPayments: { ...metrics.pendingPayments, total: Number(metrics.pendingPayments.total) },
    monthlySummary: { ...metrics.monthlySummary, receivedTotal: Number(metrics.monthlySummary.receivedTotal) },
  };
}

export function useDashboard() {
  const metrics = ref<DashboardMetrics | null>(null);
  const dashboard = useLoadState();

  const load = () =>
    dashboard.run(
      () => backApi<ApiEnvelope<DashboardMetrics>>('/api/v1/dashboard/metrics'),
      (res) => { metrics.value = parseMetrics(res.data); },
      'Não foi possível carregar o dashboard. Tente novamente em instantes.',
    );

  return { metrics, loading: dashboard.loading, showLoading: dashboard.showLoading, error: dashboard.error, load };
}
