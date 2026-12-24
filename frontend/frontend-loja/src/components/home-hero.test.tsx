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

    const loss = screen.getByRole("button", { name: "Uma perda" });
    fireEvent.click(loss);

    expect(loss.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Não existe prazo para sentir. Dá para ir no seu ritmo.")).toBeTruthy();
    expect(loss.closest("section")?.dataset.mood).toBe("perda");

    fireEvent.click(screen.getByRole("button", { name: "Não sei dizer" }));
    expect(loss.getAttribute("aria-pressed")).toBe("false");
    expect(loss.closest("section")?.dataset.mood).toBe("nsei");

    expect(fetch).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
    expect(window.location.href).toBe(address);
    expect(screen.getByRole("link", { name: "Busco atendimento" }).getAttribute("href")).toBe("#para-voce");
    expect(screen.getByRole("link", { name: "Sou terapeuta" }).getAttribute("href")).toBe("#para-terapeutas");
  });
});
