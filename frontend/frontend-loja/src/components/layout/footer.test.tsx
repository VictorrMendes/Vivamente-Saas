import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Footer } from "./footer";

describe("rodapé", () => {
  it("oferece os telefones de emergência como ligação", () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).toContain('href="tel:188"');
    expect(html).toContain('href="tel:192"');
  });
});
