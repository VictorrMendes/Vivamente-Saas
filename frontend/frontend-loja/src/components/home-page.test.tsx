import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Home from "../app/page";

describe("home institucional", () => {
  it("mantém os textos, as âncoras do menu e os dois caminhos de contato", () => {
    const html = renderToStaticMarkup(<Home />);
    for (const id of ["a-vivamente", "para-voce", "como-funciona", "para-terapeutas"]) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('href="/contato?interesse=atendimento"');
    expect(html).toContain('href="/contato?interesse=terapeuta"');
    expect(html).toContain("Pessoas que fazem do cuidado seu trabalho.");
    expect(html).toContain("Um pedido de atendimento abre uma conversa.");
    expect(html).toContain("Organização para o dia a dia");
  });
});
