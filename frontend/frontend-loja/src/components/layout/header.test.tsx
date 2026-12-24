// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Header } from "./header";
import { ProfessionalNotFound } from "../professional-not-found";

vi.mock("next/navigation", () => ({ usePathname: () => "/ana-teste" }));
afterEach(cleanup);

const links = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

describe("Header", () => {
  it("num perfil, leva ao contato daquele profissional", () => {
    render(<Header />);
    expect(links()).toContain("/ana-teste/agendar");
    expect(links()).toContain("/ana-teste#sobre");
  });

  it("volta ao menu geral quando o perfil não existe, e retoma ao sair dele", () => {
    const view = render(<><Header /><ProfessionalNotFound /></>);
    expect(links().filter((href) => href?.startsWith("/ana-teste"))).toEqual([]);
    expect(screen.getByRole("link", { name: "Encontre seu caminho" })).toBeTruthy();

    view.rerender(<><Header /></>);
    expect(links()).toContain("/ana-teste/agendar");
  });
});
