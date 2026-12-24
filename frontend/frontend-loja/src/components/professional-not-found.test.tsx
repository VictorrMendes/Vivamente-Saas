// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ProfessionalNotFound } from "./professional-not-found";

afterEach(cleanup);

describe("ProfessionalNotFound", () => {
  it("avisa que o perfil não existe e oferece dois caminhos", () => {
    render(<ProfessionalNotFound />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Terapeuta não encontrado");
    expect(screen.getByRole("link", { name: "Ver terapeutas" }).getAttribute("href")).toBe("/terapeutas");
    expect(screen.getByRole("link", { name: "Pedir indicação" }).getAttribute("href")).toBe("/contato?interesse=atendimento");
  });

  it("mostra o envelope devolvido só como enfeite, fora da leitura de tela", () => {
    render(<ProfessionalNotFound />);
    expect(screen.getByText("Devolvido").closest("[aria-hidden]")).not.toBeNull();
    expect(screen.getByText("Endereço desconhecido").closest("[aria-hidden]")).not.toBeNull();
  });
});
