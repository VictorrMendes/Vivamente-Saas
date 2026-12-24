// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import TherapistsCatalogPage from "../app/terapeutas/page";

const load = vi.fn();
vi.mock("@/lib/api/professionals-catalog", () => ({
  loadProfessionalsCatalog: (query: unknown) => load(query),
  loadCatalogSpecialties: async () => [{ id: 1, name: "Ansiedade" }],
}));
vi.mock("@/lib/api/professionals", () => ({ backendErrorMessage: () => "Serviço indisponível." }));

afterEach(cleanup);

const item = { bio: "", registration: "Registro de teste", specialties: [{ id: 1, name: "Ansiedade" }] };
const catalog = (data: object[]) => ({ ok: true, catalog: { data, pagination: { page: 1, per_page: 20, total: data.length, total_pages: 1 } } });
const open = async (params: Record<string, string> = {}) => render(await TherapistsCatalogPage({ searchParams: Promise.resolve(params) }));

describe("lista de terapeutas", () => {
  it("leva ao perfil e usa a poltrona vazia com iniciais quando não há foto ou ela falha", async () => {
    load.mockResolvedValue(catalog([
      { ...item, slug: "ana-teste", full_name: "Ana Teste", photo_url: "" },
      { ...item, slug: "bia-souza", full_name: "Bia Souza", photo_url: "https://exemplo.invalid/bia.jpg" },
    ]));
    await open();

    expect(screen.getByRole("link", { name: /Ana Teste/ }).getAttribute("href")).toBe("/ana-teste");
    const empty = screen.getByRole("img", { name: "Perfil de Ana Teste" });
    expect(empty.textContent).toBe("AT");
    expect(empty.querySelector("svg")).toBeTruthy();

    fireEvent.error(screen.getByRole("img", { name: "Bia Souza" }));
    expect(screen.getByRole("img", { name: "Perfil de Bia Souza" }).textContent).toBe("BS");
  });

  it("mostra o desenho que o terapeuta escolheu", async () => {
    load.mockResolvedValue(catalog([{ ...item, slug: "ana-teste", full_name: "Ana Teste", photo_url: "", avatar: { hair: 0, beard: 0, skin: 0, hair_color: 0, outfit: 0, chair: 0 } }]));
    await open();

    expect(screen.getByRole("img", { name: "Ilustração de Ana Teste na poltrona, com um caderno" })).toBeTruthy();
  });

  it("oferece uma indicação quando a busca não encontra ninguém", async () => {
    load.mockResolvedValue(catalog([]));
    await open({ q: "zzz" });

    expect(screen.getByRole("heading", { name: "Nenhum terapeuta encontrado" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /peça uma indicação/ }).getAttribute("href")).toBe("/contato?interesse=atendimento");
  });

  it("mostra o erro quando o serviço não responde", async () => {
    load.mockResolvedValue({ ok: false, reason: "unavailable" });
    await open();

    expect(screen.getByRole("alert").textContent).toBe("Serviço indisponível.");
  });
});
