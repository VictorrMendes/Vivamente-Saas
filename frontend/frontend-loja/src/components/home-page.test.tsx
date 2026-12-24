import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "../app/page";

const load = vi.fn();
vi.mock("@/lib/api/professionals-catalog", () => ({ loadProfessionalsCatalog: (query: unknown) => load(query) }));

const item = (slug: string, full_name: string, extra: object = {}) => ({
  slug, full_name, bio: "", registration: "Registro de teste", photo_url: "", avatar: null,
  specialties: [{ id: 1, name: "Ansiedade" }, { id: 2, name: "Luto" }, { id: 3, name: "Carreira" }],
  ...extra,
});
const catalog = (data: object[]) => ({ ok: true, catalog: { data, pagination: { page: 1, per_page: 20, total: data.length, total_pages: 1 } } });
const render = async () => renderToStaticMarkup(await Home());

beforeEach(() => { load.mockReset().mockResolvedValue(catalog([])); });

describe("home institucional", () => {
  it("mantém os textos, as âncoras do menu e os dois caminhos de contato", async () => {
    const html = await render();
    for (const id of ["a-vivamente", "para-voce", "como-funciona", "para-terapeutas"]) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('href="/contato?interesse=atendimento"');
    expect(html).toContain('href="/contato?interesse=terapeuta"');
    expect(html).toContain("Cuidar também é conectar.");
    expect(html).toContain("Toda pessoa tem uma história. E toda história merece ser escutada.");
    expect(html).toContain("Com carinho,");
    expect(html).toContain('aria-label="VivaMente"');
    expect(html).toContain("Um pedido de atendimento abre uma conversa.");
    expect(html).toContain("Organização para o dia a dia");
  });

  it("apresenta até quatro terapeutas, com retrato, duas especialidades e o caminho para a lista", async () => {
    load.mockResolvedValue(catalog([
      item("ana", "Ana Teste", { avatar: 1 }),
      item("bia", "Bia Teste"), item("caio", "Caio Teste"), item("duda", "Duda Teste"), item("eva", "Eva Teste"),
    ]));
    const html = await render();

    expect(html).toContain("Quem atende");
    expect(html).toContain('href="/ana"');
    expect(html).toContain("Ilustração de Ana Teste na poltrona, com um caderno");
    expect(html).toContain("Perfil de Bia Teste");
    expect(html).toContain("Ansiedade · Luto");
    expect(html).not.toContain("Ansiedade · Luto · Carreira");
    expect(html).toContain('href="/duda"');
    expect(html).not.toContain("Eva Teste");
    expect(html).toContain('href="/terapeutas"');
  });

  it("sem ninguém publicado, não abre a seção", async () => {
    expect(await render()).not.toContain("Quem atende");
  });

  it("com o serviço fora do ar, a home continua de pé e o erro vai para o log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    load.mockResolvedValue({ ok: false, reason: "unavailable" });
    const html = await render();

    expect(html).not.toContain("Quem atende");
    expect(html).toContain("Cuidar também é conectar.");
    expect(log).toHaveBeenCalledWith(expect.stringContaining("unavailable"));
    log.mockRestore();
  });
});
