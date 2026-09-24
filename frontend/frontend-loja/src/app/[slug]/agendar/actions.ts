"use server";

import { redirect } from "next/navigation";
import { createAppointmentRequest } from "@/lib/api/appointment-requests";
import { BackApiError, BackUnavailableError } from "@/lib/api/back-client";
import { friendlyBackError } from "@/lib/api/back-errors";
import { validateContactFields, type ContactFieldErrors } from "./validate";

export type ActionState = {
  fieldErrors: ContactFieldErrors & Partial<Record<"service", string>>;
  formError: string | null;
};

const GENERIC_INVALID = "Não foi possível enviar. Confira os dados informados e tente novamente.";
const GENERIC_UNAVAILABLE =
  "Não foi possível enviar sua solicitação agora. Tente novamente mais tarde.";

/**
 * O Back não devolve erro por campo estruturado nesse endpoint — só uma string `detail`
 * ("campo: mensagem", com repr do Python em erros padrão do DRF). friendlyBackError a traduz.
 */
function parseBackDetail(detail: string | undefined): ActionState {
  const friendly = friendlyBackError(detail, GENERIC_INVALID);
  if (friendly.field) return { fieldErrors: { [friendly.field]: friendly.message }, formError: null };
  return { fieldErrors: {}, formError: friendly.message };
}

export async function submitAppointmentRequest(
  slug: string,
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const serviceRaw = String(formData.get("service") ?? "");
  const preferredSlot = String(formData.get("preferredSlot") ?? "") || null;

  const fieldErrors: ActionState["fieldErrors"] = validateContactFields({ name, email, message, phone });

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, formError: null };
  }

  try {
    await createAppointmentRequest({
      professionalSlug: slug,
      name,
      email,
      phone: phone || undefined,
      message: message || undefined,
      service: serviceRaw ? Number(serviceRaw) : null,
      preferredSlot,
    });
  } catch (error) {
    if (error instanceof BackApiError) {
      if (error.status === 429) {
        return {
          fieldErrors: {},
          formError: "Estamos recebendo muitas solicitações agora. Tente novamente em instantes.",
        };
      }
      if (error.status === 400) {
        return parseBackDetail(error.body?.detail);
      }
    }
    if (error instanceof BackUnavailableError || error instanceof BackApiError) {
      return { fieldErrors: {}, formError: GENERIC_UNAVAILABLE };
    }
    return { fieldErrors: {}, formError: GENERIC_UNAVAILABLE };
  }

  redirect(`/${slug}/agendar/sucesso`);
}
