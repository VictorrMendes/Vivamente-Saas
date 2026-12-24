// Confirmado direto no código real do Back (config/dashboard.py, _compute_metrics).
export interface DashboardMetrics {
  newLeads: number;
  activeClients: number;
  sessionsThisMonth: number;
  appointmentsToday: number;
  pendingPayments: { count: number; total: number };
  monthlySummary: { receivedTotal: number; sessionsCount: number };
}
