// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { CompanyContactForm } from "./form";

// Sem vitest.config.ts com `globals: true` nesse projeto, o auto-cleanup do
// RTL (que depende de um afterEach global) não se registra sozinho.
afterEach(cleanup);

// submitCompanyContact importa institutional-requests.ts -> back-client.ts,
// que tem `import "server-only"` (lança fora do runtime do Next) - mockado
// por inteiro, simulando exatamente o bug reportado: e-mail inválido volta
// com fieldErrors sem lançar (comportamento real do React 19 com Server
// Actions: a action retornar normalmente já é o gatilho do reset nativo do
// <form>, então esse é o cenário que precisa preservar os valores).
vi.mock("./actions", () => ({
  submitCompanyContact: vi.fn(async (_audience: string, _prev: unknown, formData: FormData) => {
    const email = String(formData.get("email") ?? "");
    if (!email.includes("@")) {
      return { fieldErrors: { email: "Informe um e-mail válido." }, formError: null, success: false };
    }
    return { fieldErrors: {}, formError: null, success: true };
  }),
}));

describe("CompanyContactForm — preservação de valores", () => {
  it("mantém nome, e-mail, telefone e mensagem depois de um erro de validação", async () => {
    render(<CompanyContactForm audience="atendimento" isMock={false} />);

    fireEvent.change(screen.getByLabelText("Meu nome é"), { target: { value: "Joana Silva" } });
    fireEvent.change(screen.getByLabelText("Me respondam em"), { target: { value: "email-invalido" } });
    fireEvent.change(screen.getByLabelText(/telefone/i), { target: { value: "11999998888" } });
    fireEvent.change(screen.getByLabelText("O que você procura"), { target: { value: "Preciso de indicação" } });

    fireEvent.click(screen.getByRole("button", { name: /enviar solicitação/i }));

    await waitFor(() => expect(screen.getByText("Informe um e-mail válido.")).toBeTruthy());

    expect((screen.getByLabelText("Meu nome é") as HTMLInputElement).value).toBe("Joana Silva");
    expect((screen.getByLabelText("Me respondam em") as HTMLInputElement).value).toBe("email-invalido");
    expect((screen.getByLabelText(/telefone/i) as HTMLInputElement).value).toBe("11999998888");
    expect((screen.getByLabelText("O que você procura") as HTMLTextAreaElement).value).toBe("Preciso de indicação");
  });

  it("mantém a especialidade preenchida (audience=terapeuta) depois de um erro", async () => {
    render(<CompanyContactForm audience="terapeuta" isMock={false} />);

    fireEvent.change(screen.getByLabelText("Meu nome é"), { target: { value: "Dra. Ana" } });
    fireEvent.change(screen.getByLabelText("Me respondam em"), { target: { value: "sem-arroba" } });
    fireEvent.change(screen.getByLabelText(/Atuo com/), { target: { value: "Terapia de casal" } });
    fireEvent.change(screen.getByLabelText("Fale sobre o seu trabalho"), { target: { value: "Trabalho com..." } });

    fireEvent.click(screen.getByRole("button", { name: /enviar interesse/i }));

    await waitFor(() => expect(screen.getByText("Informe um e-mail válido.")).toBeTruthy());

    expect((screen.getByLabelText(/Atuo com/) as HTMLInputElement).value).toBe("Terapia de casal");
  });

  it("mostra sucesso só depois da confirmação, e o aviso de simulação em modo mock", async () => {
    render(<CompanyContactForm audience="atendimento" isMock />);

    fireEvent.change(screen.getByLabelText("Meu nome é"), { target: { value: "Joana" } });
    fireEvent.change(screen.getByLabelText("Me respondam em"), { target: { value: "joana@teste.com" } });
    fireEvent.change(screen.getByLabelText("O que você procura"), { target: { value: "Ajuda" } });

    expect(screen.queryByRole("heading", { level: 1 })?.textContent).not.toMatch(/enviada/i);
    fireEvent.click(screen.getByRole("button", { name: /enviar solicitação/i }));

    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/mensagem enviada/i));
    expect(screen.getByText(/foi simulado/i)).toBeTruthy();
  });
});

describe("CompanyContactForm — a carta", () => {
  it("marca o público atual e leva ao outro", () => {
    render(<CompanyContactForm audience="atendimento" isMock={false} />);
    expect(screen.getByRole("link", { name: "Busco atendimento" }).getAttribute("aria-current")).toBe("page");
    const therapist = screen.getByRole("link", { name: "Sou terapeuta" });
    expect(therapist.getAttribute("aria-current")).toBeNull();
    expect(therapist.getAttribute("href")).toBe("/contato?interesse=terapeuta");
  });

  it("mostra os telefones de emergência junto da carta", () => {
    render(<CompanyContactForm audience="terapeuta" isMock={false} />);
    expect(screen.getByRole("link", { name: "188 (CVV)" }).getAttribute("href")).toBe("tel:188");
    expect(screen.getByRole("link", { name: "192 (SAMU)" }).getAttribute("href")).toBe("tel:192");
  });
});

describe("CompanyContactForm — limites de caracteres", () => {
  it("campos têm maxLength do Back e a mensagem mostra o contador", () => {
    render(<CompanyContactForm audience="atendimento" isMock={false} />);
    expect(screen.getByLabelText("Meu nome é")).toHaveProperty("maxLength", 200);
    expect(screen.getByLabelText("Me respondam em")).toHaveProperty("maxLength", 254);
    const message = screen.getByLabelText("O que você procura");
    expect(message).toHaveProperty("maxLength", 2000);
    fireEvent.change(message, { target: { value: "olá" } });
    expect(screen.getByText("3/2000")).toBeTruthy();
  });
});
