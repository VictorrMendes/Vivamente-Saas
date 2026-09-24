"use server";

import { createInstitutionalRequest } from "@/lib/api/institutional-requests";
import { BackApiError, BackUnavailableError } from "@/lib/api/back-client";
import { validateContactFields, type ContactFieldErrors } from "../[slug]/agendar/validate";
import type { InstitutionalRequestKind } from "@/lib/api/types";
import { LIMITS } from "@/lib/field-limits";
import { friendlyBackError } from "@/lib/api/back-errors";

export type ContactActionState = {
  fieldErrors: ContactFieldErrors;
  formError: string | null;
  success: boolean;
};

const GENERIC_INVALID = "Não foi possível enviar. Confira os dados informados e tente novamente.";
const GENERIC_UNAVAILABLE =
  "Não foi possível enviar sua mensagem agora. Tente novamente mais tarde.";

const KIND_BY_AUDIENCE: Record<"atendimento" | "terapeuta", InstitutionalRequestKind> = {
  atendimento: "PATIENT",
  terapeuta: "THERAPIST_INTEREST",
};

export async function submitCompanyContact(
  audience: "atendimento" | "terapeuta",
  _prevState: ContactActionState,
  formData: FormData,
): Promise<ContactActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const specialty = String(formData.get("specialty") ?? "").trim();
  let message = String(formData.get("message") ?? "").trim();

  const fieldErrors = validateContactFields({ name, email, message, phone, specialty });
  // "Área de atuação" entra no início da mensagem: o total é que não pode passar do limite.
  const specialtyPrefix = audience === "terapeuta" && specialty ? `Área de atuação: ${specialty}\n` : "";
  if (!fieldErrors.message && specialtyPrefix.length + message.length > LIMITS.message) {
    fieldErrors.message = `A mensagem pode ter no máximo ${LIMITS.message - specialtyPrefix.length} caracteres.`;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, formError: null, success: false };
  }

  message = `${specialtyPrefix}${message}`;

  try {
    await createInstitutionalRequest({
      kind: KIND_BY_AUDIENCE[audience],
      name,
      email,
      phone: phone || undefined,
      message,
    });
  } catch (error) {
    if (error instanceof BackApiError && error.status === 429) {
      return {
        fieldErrors: {},
        formError: "Estamos recebendo muitas mensagens agora. Tente novamente em instantes.",
        success: false,
      };
    }
    if (error instanceof BackApiError && error.status === 400) {
      // Não é "indisponível" - é um erro de validação de verdade, que não some sozinho. O detalhe
      // cru do Back (repr do Python, nome interno de campo) nunca chega na tela: vira frase em português.
      const friendly = friendlyBackError(error.body?.detail, GENERIC_INVALID);
      if (friendly.field && friendly.field !== "service") {
        return { fieldErrors: { [friendly.field]: friendly.message }, formError: null, success: false };
      }
      return { fieldErrors: {}, formError: friendly.message, success: false };
    }
    if (error instanceof BackUnavailableError || error instanceof BackApiError) {
      return { fieldErrors: {}, formError: GENERIC_UNAVAILABLE, success: false };
    }
    return { fieldErrors: {}, formError: GENERIC_UNAVAILABLE, success: false };
  }

  return { fieldErrors: {}, formError: null, success: true };
}
