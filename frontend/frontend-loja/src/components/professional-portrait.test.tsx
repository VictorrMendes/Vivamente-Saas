// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { avatarDrawing, avatarOptions, type Avatar } from "@vivamente/design/avatar";
import { ProfessionalPortrait } from "./professional-portrait";

afterEach(cleanup);

const DRAWING: Avatar = 1;
const drawn = "Ilustração de Ana na poltrona, com um caderno";
const markup = (id: number) => avatarDrawing(id)!.markup;

describe("avatarDrawing", () => {
  // 12 é o AVATAR_COUNT de backend/back/apps/professionals/validators.py.
  it("tem os doze desenhos prontos, numerados de 1 a 12, todos diferentes e com nome próprio", () => {
    expect(avatarOptions.map((option) => option.id)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(new Set(avatarOptions.map((option) => option.label)).size).toBe(12);
    expect(new Set(avatarOptions.map((option) => markup(option.id))).size).toBe(12);
    for (const { id } of avatarOptions) {
      expect(markup(id)).not.toMatch(/undefined|NaN/);
      expect(avatarDrawing(id)?.background).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("só os dois desenhos de barba têm barba", () => {
    expect(avatarOptions.filter((option) => markup(option.id).includes("data-beard")).map((option) => option.id)).toEqual([5, 9]);
  });

  it("não desenha o que não está na lista", () => {
    for (const value of [null, undefined, 0, 13, -1, 1.5, "1", true, {}, { hair: 1 }]) {
      expect(avatarDrawing(value)).toBeNull();
    }
  });
});

describe("ProfessionalPortrait", () => {
  it("sem foto e sem desenho, a poltrona espera com o caderno e as iniciais", () => {
    const { container } = render(<ProfessionalPortrait name="Ana Lima" photoUrl="" avatar={null} />);
    expect(screen.getByRole("img", { name: "Perfil de Ana Lima" }).textContent).toBe("AL");
    expect(container.querySelector("[data-book]")).not.toBeNull();
  });

  it("sem foto, mostra o desenho escolhido", () => {
    render(<ProfessionalPortrait name="Ana" photoUrl="" avatar={DRAWING} />);
    expect(screen.getByRole("img", { name: drawn })).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Perfil de Ana" })).toBeNull();
  });

  it("a foto vale mais que o desenho, e o desenho assume se ela falhar", () => {
    render(<ProfessionalPortrait name="Ana" photoUrl="https://exemplo.invalid/ana.jpg" avatar={DRAWING} />);
    expect(screen.queryByRole("img", { name: drawn })).toBeNull();
    fireEvent.error(screen.getByRole("img", { name: "Ana" }));
    expect(screen.getByRole("img", { name: drawn })).toBeTruthy();
  });
});
