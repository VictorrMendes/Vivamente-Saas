// Traduz o `detail` de um erro 400 do Back para uma mensagem que cabe na tela.
//
// O Back monta `detail` como "campo: mensagem" (config/exceptions.py::_detail_from). Quando a
// causa é uma validação padrão do DRF, a mensagem vem como repr do Python, por exemplo
// `email: [ErrorDetail(string='Enter a valid email address.', code='invalid')]`, em inglês e com
// nome interno de campo. Isso nunca vai para o visitante: vira uma frase em português.

export type PublicFormField = "name" | "email" | "phone" | "message" | "service";

const FIELD_LABEL: Record<string, { label: string; field?: PublicFormField }> = {
  name: { label: "O nome", field: "name" },
  email: { label: "O e-mail", field: "email" },
  phone: { label: "O telefone", field: "phone" },
  message: { label: "A mensagem", field: "message" },
  service: { label: "O serviço", field: "service" },
  preferredSlot: { label: "O horário escolhido" },
  professionalSlug: { label: "O profissional" },
  kind: { label: "O tipo de contato" },
};

const CODE_REASON: Record<string, string> = {
  max_length: "passou do tamanho permitido",
  blank: "precisa ser preenchido",
  required: "precisa ser preenchido",
  null: "precisa ser preenchido",
};
const DEFAULT_REASON = "não é válido";

export type FriendlyBackError = { field?: PublicFormField; message: string };

export function friendlyBackError(detail: string | undefined, fallback: string): FriendlyBackError {
  if (!detail) return { message: fallback };

  const match = /^(\w+): ([\s\S]*)$/.exec(detail);
  const key = match?.[1];
  const rest = match?.[2] ?? detail;
  const known = key ? FIELD_LABEL[key] : undefined;

  if (rest.includes("ErrorDetail(")) {
    if (!known) return { message: fallback };
    const code = /code='(\w+)'/.exec(rest)?.[1] ?? "";
    return { field: known.field, message: `${known.label} ${CODE_REASON[code] ?? DEFAULT_REASON}.` };
  }

  // Mensagem do Back já em português, sem repr (ex.: "service: Serviço não pertence a este profissional.";
  // com vários campos, "email: ...; phone: ..."). Só a mostramos quando o campo é do formulário, e só a
  // do primeiro campo; caso contrário, o texto genérico.
  if (!known?.field) return { message: fallback };
  return { field: known.field, message: rest.split(/; (?=\w+: )/)[0] };
}
