import type { AppointmentStatus } from '@/types/appointment';

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  PENDING: 'Pendente',
  CONFIRMED: 'Confirmado',
  COMPLETED: 'Concluído',
  CANCELLED: 'Cancelado',
  DECLINED: 'Recusado',
  IN_PROGRESS: 'Em atendimento',
  NO_SHOW: 'Faltou',
};

export const APPOINTMENT_STATUS_VARIANT: Record<AppointmentStatus, 'warning' | 'primary' | 'success' | 'neutral' | 'error'> = {
  PENDING: 'warning',
  CONFIRMED: 'primary',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  DECLINED: 'neutral',
  IN_PROGRESS: 'success',
  NO_SHOW: 'error',
};

/** Cor de cada status na agenda. O nome do status sempre acompanha a cor; o que já passou fica neutro. */
export const APPOINTMENT_TONE: Record<AppointmentStatus, { card: string; dot: string }> = {
  CONFIRMED: { card: 'border-l-success bg-success-bg', dot: 'bg-success' },
  IN_PROGRESS: { card: 'border-l-success bg-success-bg', dot: 'bg-success' },
  PENDING: { card: 'border-l-warning bg-warning-bg', dot: 'bg-warning' },
  CANCELLED: { card: 'border-l-error bg-error-bg', dot: 'bg-error' },
  DECLINED: { card: 'border-l-error bg-error-bg', dot: 'bg-error' },
  COMPLETED: { card: 'border-l-border-strong bg-transparent', dot: 'bg-border-strong' },
  NO_SHOW: { card: 'border-l-border-strong bg-transparent', dot: 'bg-border-strong' },
};

export const APPOINTMENT_LEGEND: { label: string; dot: string; statuses: AppointmentStatus[] }[] = [
  { label: 'Confirmados', dot: 'bg-success', statuses: ['CONFIRMED', 'IN_PROGRESS'] },
  { label: 'Pendentes', dot: 'bg-warning', statuses: ['PENDING'] },
  { label: 'Cancelados', dot: 'bg-error', statuses: ['CANCELLED', 'DECLINED'] },
];
