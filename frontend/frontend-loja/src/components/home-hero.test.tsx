// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HomeHero } from "./home-hero";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("topo da home", () => {
  it("muda só a tela ao escolher um motivo: nada sai do navegador", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const address = window.location.href;
    const storage = vi.spyOn(Storage.prototype, "setItem");
    render(<HomeHero />);

    const scene = screen.getByRole("img", { name: /Duas poltronas/ });
    const reply = scene.closest("section")?.querySelector('[aria-live="polite"]');
    expect(reply?.textContent).toBe("");
    for (const [name, mood] of [
      ["Não sei dizer", "nsei"],
      ["Ansiedade", "ansiedade"],
      ["Cansaço do trabalho", "trabalho"],
      ["Uma perda", "perda"],
      ["Relacionamentos", "relacoes"],
    ]) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(reply?.textContent).toBe(mood === "nsei" ? "Tudo bem não saber. Podemos indicar alguém para começar." : "");
      expect(screen.getByRole("button", { pressed: true }).textContent).toBe(name);
      expect(scene.closest("section")?.dataset.mood).toBe(mood);
      expect(screen.getByRole("img", { name: /Duas poltronas/ })).toBe(scene);
    }

    expect(fetch).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
    expect(window.location.href).toBe(address);
    expect(screen.getByRole("link", { name: "Busco atendimento" }).getAttribute("href")).toBe("#para-voce");
    expect(screen.getByRole("link", { name: "Sou terapeuta" }).getAttribute("href")).toBe("#para-terapeutas");
  });
});
