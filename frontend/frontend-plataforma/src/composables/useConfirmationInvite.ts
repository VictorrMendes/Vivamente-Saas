import { ref } from 'vue';
import { ApiError, backApi } from '@/services/api/client';
import { useToast } from '@/composables/useToast';
import type { ApiEnvelope } from '@/types/api';
import type { Appointment } from '@/types/appointment';

interface ConfirmationInvite {
  whatsappUrl: string;
  confirmationUrl: string;
}

// O link de confirmação vale 48 h e é de uso único: gerar outro invalida o que já foi enviado ao paciente.
const INVITE_VALID_MS = 48 * 60 * 60 * 1000;

/**
 * Convite de confirmação da consulta. `ask` gera o link direto; se há um convite recente,
 * antes guarda a consulta em `resendTarget` para a tela perguntar, e `confirmResend` segue em frente.
 */
export function useConfirmationInvite() {
  const toast = useToast();
  const requestingId = ref<number | null>(null);
  const invite = ref<ConfirmationInvite | null>(null);
  const resendTarget = ref<Appointment | null>(null);

  async function request(appt: Appointment) {
    requestingId.value = appt.id;
    invite.value = null;
    try {
      invite.value = (await backApi<ApiEnvelope<ConfirmationInvite>>(
        `/api/v1/appointments/${appt.id}/request-confirmation`, { method: 'POST' },
      )).data;
      // A tela pode ainda não ter recarregado: sem isto, pedir de novo trocaria o link sem avisar.
      appt.confirmationRequestedAt = new Date().toISOString();
    } catch (err) {
      // O Back já devolve a causa em português (ex.: WhatsApp do cliente ausente).
      const validation = err instanceof ApiError && err.status === 400;
      toast.error(
        validation ? err.message : 'Não foi possível gerar o convite agora. Tente novamente em instantes.',
        validation && /whatsapp/i.test(err.message) ? { label: 'Abrir cadastro do cliente', to: `/clientes/${appt.client}` } : undefined,
      );
    } finally {
      requestingId.value = null;
    }
  }

  function ask(appt: Appointment) {
    const sentAt = appt.confirmationRequestedAt ? Date.parse(appt.confirmationRequestedAt) : NaN;
    if (Number.isFinite(sentAt) && Date.now() - sentAt < INVITE_VALID_MS) resendTarget.value = appt;
    else request(appt);
  }

  function confirmResend() {
    if (resendTarget.value) request(resendTarget.value);
    resendTarget.value = null;
  }

  return { requestingId, invite, resendTarget, ask, confirmResend };
}
