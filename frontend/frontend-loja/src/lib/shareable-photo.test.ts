import { describe, expect, it } from "vitest";
import { shareablePhotoUrl } from "./shareable-photo";

describe("shareablePhotoUrl", () => {
  it("mantém endereços http e https", () => {
    expect(shareablePhotoUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(shareablePhotoUrl("http://cdn.example.com/a.jpg")).toBe("http://cdn.example.com/a.jpg");
  });

  it("descarta imagem inline, vazio e valores inválidos", () => {
    expect(shareablePhotoUrl("data:image/jpeg;base64,AAAA")).toBeUndefined();
    expect(shareablePhotoUrl("")).toBeUndefined();
    expect(shareablePhotoUrl(null)).toBeUndefined();
    expect(shareablePhotoUrl("javascript:alert(1)")).toBeUndefined();
  });
});
