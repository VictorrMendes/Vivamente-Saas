import { beforeEach, describe, expect, it, vi } from "vitest";

// back-client.ts tem `import "server-only"` (lança fora do runtime do Next): mockado por
// inteiro, com as mesmas classes de erro que actions.ts usa em `instanceof`.
class BackApiError extends Error {
  constructor(public status: number, public body: { detail?: string } | null) {
    super(body?.detail ?? `Back respondeu ${status}`);
    this.name = "BackApiError";
  }
}
class BackUnavailableError extends Error {
  constructor(public cause: unknown) {
    super("Não foi possível conectar ao Back.");
    this.name = "BackUnavailableError";
  }
}
vi.mock("@/lib/api/back-client", () => ({ BackApiError, BackUnavailableError }));

const createAppointmentRequest = vi.fn();
vi.mock("@/lib/api/appointment-requests", () => ({
  createAppointmentRequest: (...args: unknown[]) => createAppointmentRequest(...args),
}));

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));

const { submitAppointmentRequest } = await import("./actions");

const initialState = { fieldErrors: {}, formError: null };
const valid = { name: "Ana", email: "ana@x.com", phone: "", message: "Quero agendar", service: "", preferredSlot: "" };

function formData(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

describe("submitAppointmentRequest", () => {
  beforeEach(() => {
    createAppointmentRequest.mockReset();
    redirect.mockClear();
  });

  it("valida no servidor e não chama o Back com campos acima do limite ou vazios", async () => {
    const state = await submitAppointmentRequest(
      "ana", initialState,
      formData({ ...valid, name: "", phone: "1".repeat(31), message: "m".repeat(2001) }),
    );

    expect(Object.keys(state.fieldErrors).sort()).toEqual(["message", "name", "phone"]);
    expect(createAppointmentRequest).not.toHaveBeenCalled();
  });

  it("sucesso: envia os dados normalizados e redireciona para a página de sucesso", async () => {
    createAppointmentRequest.mockResolvedValueOnce({});

    await expect(
      submitAppointmentRequest("ana", initialState, formData({ ...valid, service: "7", preferredSlot: "2027-01-01T13:00:00Z" })),
    ).rejects.toThrow("NEXT_REDIRECT:/ana/agendar/sucesso");

    expect(createAppointmentRequest).toHaveBeenCalledWith({
      professionalSlug: "ana", name: "Ana", email: "ana@x.com", phone: undefined,
      message: "Quero agendar", service: 7, preferredSlot: "2027-01-01T13:00:00Z",
    });
  });

  it("400 sobre o serviço vai para o campo do serviço; erro padrão do DRF vira frase em português", async () => {
    createAppointmentRequest.mockRejectedValueOnce(new BackApiError(400, { detail: "service: Serviço não pertence a este profissional." }));
    const service = await submitAppointmentRequest("ana", initialState, formData(valid));
    expect(service.fieldErrors).toEqual({ service: "Serviço não pertence a este profissional." });

    createAppointmentRequest.mockRejectedValueOnce(
      new BackApiError(400, { detail: "email: [ErrorDetail(string='Enter a valid email address.', code='invalid')]" }),
    );
    const email = await submitAppointmentRequest("ana", initialState, formData(valid));
    expect(email.fieldErrors).toEqual({ email: "O e-mail não é válido." });
    expect(JSON.stringify(email)).not.toMatch(/ErrorDetail/);
  });

  it("429 e indisponibilidade têm mensagens próprias", async () => {
    createAppointmentRequest.mockRejectedValueOnce(new BackApiError(429, null));
    expect((await submitAppointmentRequest("ana", initialState, formData(valid))).formError).toMatch(/muitas solicitações/i);

    createAppointmentRequest.mockRejectedValueOnce(new BackUnavailableError(new Error("ECONNREFUSED")));
    expect((await submitAppointmentRequest("ana", initialState, formData(valid))).formError).toMatch(/tente novamente mais tarde/i);
  });
});
