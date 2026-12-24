// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { avatarChoices, avatarDrawing, type Avatar } from "@vivamente/design/avatar";
import { ProfessionalPortrait } from "./professional-portrait";

afterEach(cleanup);

const DRAWING: Avatar = { hair: 1, beard: 0, skin: 2, hair_color: 0, outfit: 3, chair: 1 };
// Mesmos limites de AVATAR_OPTIONS em backend/back/apps/professionals/validators.py.
const TOTALS: Avatar = { hair: 5, beard: 2, skin: 6, hair_color: 6, outfit: 6, chair: 4 };
const drawn = "Ilustração de Ana na poltrona, com um caderno";

describe("avatarDrawing", () => {
  it("desenha cada opção que o back aceita e recusa a primeira que não existe", () => {
    for (const key of Object.keys(TOTALS) as (keyof Avatar)[]) {
      for (let choice = 0; choice < TOTALS[key]; choice++) {
        const drawing = avatarDrawing({ ...DRAWING, [key]: choice });
        expect(drawing?.markup).not.toMatch(/undefined|NaN/);
        expect(drawing?.background).toMatch(/^#[0-9a-f]{6}$/i);
      }
      expect(avatarDrawing({ ...DRAWING, [key]: TOTALS[key] })).toBeNull();
    }
  });

  it("a barba é uma escolha à parte, em qualquer cabelo", () => {
    for (let hair = 0; hair < TOTALS.hair; hair++) {
      const without = avatarDrawing({ ...DRAWING, hair })!.markup;
      const withBeard = avatarDrawing({ ...DRAWING, hair, beard: 1 })!.markup;
      expect(without).not.toContain("data-beard");
      expect(withBeard).toContain("data-beard");
    }
  });

  it("os nomes das opções acompanham o que dá para desenhar", () => {
    expect(Object.fromEntries(avatarChoices.map((choice) => [choice.key, choice.options.length]))).toEqual(TOTALS);
  });

  it("não desenha com dado ausente ou de outro formato", () => {
    for (const value of [null, undefined, {}, "1", { ...DRAWING, hair: -1 }, { ...DRAWING, skin: "2" }, { ...DRAWING, chair: 1.5 }]) {
      expect(avatarDrawing(value)).toBeNull();
    }
  });

  it("cada escolha muda o desenho", () => {
    const base = avatarDrawing(DRAWING)?.markup;
    for (const key of Object.keys(TOTALS) as (keyof Avatar)[]) {
      expect(avatarDrawing({ ...DRAWING, [key]: (DRAWING[key] + 1) % TOTALS[key] })?.markup).not.toBe(base);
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
