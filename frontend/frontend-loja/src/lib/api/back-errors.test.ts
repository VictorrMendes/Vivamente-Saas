import { describe, expect, it } from "vitest";
import { friendlyBackError } from "./back-errors";

const FALLBACK = "Confira os dados e tente novamente.";

describe("friendlyBackError", () => {
  it("e-mail inválido do DRF vira frase em português, ligada ao campo, sem repr do Python", () => {
    const result = friendlyBackError("email: [ErrorDetail(string='Enter a valid email address.', code='invalid')]", FALLBACK);
    expect(result).toEqual({ field: "email", message: "O e-mail não é válido." });
    expect(result.message).not.toMatch(/ErrorDetail|Enter a valid/);
  });

  it("tamanho excedido e campo obrigatório", () => {
    expect(friendlyBackError("phone: [ErrorDetail(string='Ensure this field has no more than 30 characters.', code='max_length')]", FALLBACK))
      .toEqual({ field: "phone", message: "O telefone passou do tamanho permitido." });
    expect(friendlyBackError("name: [ErrorDetail(string='This field may not be blank.', code='blank')]", FALLBACK))
      .toEqual({ field: "name", message: "O nome precisa ser preenchido." });
  });

  it("campo que não está no formulário (kind, slug) não vaza o nome interno: texto genérico ou frase sem campo", () => {
    expect(friendlyBackError("kind: [ErrorDetail(string='\"x\" is not a valid choice.', code='invalid_choice')]", FALLBACK))
      .toEqual({ field: undefined, message: "O tipo de contato não é válido." });
    expect(friendlyBackError("campoinventado: [ErrorDetail(string='x', code='invalid')]", FALLBACK)).toEqual({ message: FALLBACK });
  });

  it("mensagem própria do Back sobre o serviço continua indo para o campo do serviço", () => {
    expect(friendlyBackError("service: Serviço não pertence a este profissional.", FALLBACK))
      .toEqual({ field: "service", message: "Serviço não pertence a este profissional." });
  });

  it("formato atual do Back (campo: mensagem em português, sem repr): mensagem vai para o campo", () => {
    expect(friendlyBackError("email: Insira um endereço de email válido.; phone: Certifique-se de que este campo não tenha mais de 30 caracteres.", FALLBACK))
      .toEqual({ field: "email", message: "Insira um endereço de email válido." });
    expect(friendlyBackError("kind: \"x\" não é um escolha válido.", FALLBACK))
      .toEqual({ message: FALLBACK });
    expect(friendlyBackError("campoinventado: x", FALLBACK)).toEqual({ message: FALLBACK });
  });

  it("sem detalhe, detalhe sem campo com repr ou texto desconhecido: só o texto genérico", () => {
    expect(friendlyBackError(undefined, FALLBACK)).toEqual({ message: FALLBACK });
    expect(friendlyBackError("[ErrorDetail(string='x', code='invalid')]", FALLBACK)).toEqual({ message: FALLBACK });
    expect(friendlyBackError("Erro interno: traceback...", FALLBACK)).toEqual({ message: FALLBACK });
  });
});
