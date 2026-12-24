import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AgendarPage from "./page";

const load = vi.fn();
vi.mock("@/lib/api/professionals", () => ({
  loadPublicProfessional: (slug: string) => load(slug),
  backendErrorMessage: () => "Não foi possível carregar o perfil agora.",
}));
vi.mock("@/lib/api/availability", () => ({ getAvailableSlots: async () => [] }));
vi.mock("./form", () => ({ AppointmentForm: () => <form /> }));

const render = async () => renderToStaticMarkup(await AgendarPage({ params: Promise.resolve({ slug: "ana-teste" }) }));

describe("página de agendamento", () => {
  it("escreve a carta para o profissional do perfil", async () => {
    load.mockResolvedValue({ ok: true, professional: { slug: "ana-teste", full_name: "Dra. Ana Teste", photo_url: "", registration: "CRP 00/000", services: [] } });
    const html = await render();
    expect(html).toMatch(/<h1[^>]*>Oi, Ana\.<\/h1>/);
    expect(html).toContain("Solicitar atendimento com Dra. Ana Teste");
    expect(html).toContain("não é uma consulta confirmada");
    expect(html).toContain("CRP 00/000");
    expect(html).toContain('href="/ana-teste"');
  });

  it("mostra o erro sem montar o formulário quando o perfil não carrega", async () => {
    load.mockResolvedValue({ ok: false, reason: "unavailable" });
    const html = await render();
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("<form");
  });
});
