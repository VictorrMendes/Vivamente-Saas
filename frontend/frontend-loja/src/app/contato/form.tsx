"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { ArrowRight, FlaskConical } from "lucide-react";
import { submitCompanyContact, type ContactActionState } from "./actions";
import { FieldCount } from "@/components/field-count";
import { Armchair } from "@/components/armchair";
import { DeskLetter, Envelope, SentLetter } from "@/components/letter";
import styles from "@/components/letter.module.css";
import { LIMITS } from "@/lib/field-limits";

const initialActionState: ContactActionState = { fieldErrors: {}, formError: null, success: false };

// Valores vivem aqui, fora do estado da action — um <form> de Server Action
// é resetado pelo React sempre que a action retorna sem lançar (inclusive em
// erro de validação), então um input sem controle perderia tudo que a
// pessoa digitou. Mantendo o valor em estado do componente, o reset do DOM
// não importa: o React reaplica esse valor no controlled input no mesmo render.
type Values = { name: string; email: string; phone: string; specialty: string; message: string };
const EMPTY_VALUES: Values = { name: "", email: "", phone: "", specialty: "", message: "" };

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`landing-button ${styles.send}`} disabled={pending} aria-busy={pending}>
      {pending ? "Enviando..." : label} <ArrowRight size={18} aria-hidden />
    </button>
  );
}

export function CompanyContactForm({ audience, isMock }: { audience: "atendimento" | "terapeuta"; isMock: boolean }) {
  const isTherapist = audience === "terapeuta";
  const action = submitCompanyContact.bind(null, audience);
  const [state, formAction] = useActionState(action, initialActionState);
  const [values, setValues] = useState<Values>(EMPTY_VALUES);

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  if (state.success) {
    return (
      <SentLetter>
        <div role="status">
          <h1>Mensagem enviada</h1>
          <p>
            {isMock
              ? "Isso foi simulado — ambiente de demonstração, nada foi enviado de verdade."
              : isTherapist
                ? "Recebemos sua manifestação de interesse. A equipe VivaMente vai entrar em contato."
                : "Recebemos seu pedido de indicação. A equipe VivaMente vai entrar em contato para ajudar você a encontrar um caminho."}
          </p>
        </div>
        <Link href="/" className="landing-button">Voltar para a página inicial</Link>
      </SentLetter>
    );
  }

  const fieldProps = (field: keyof Values, ...hints: string[]) => ({
    id: `company-${field}`,
    name: field,
    value: values[field],
    onChange: handleChange,
    "aria-invalid": Boolean(state.fieldErrors[field]),
    "aria-describedby": [...hints, ...(state.fieldErrors[field] ? [`company-${field}-error`] : [])].join(" ") || undefined,
  });
  const fieldError = (field: keyof Values) =>
    state.fieldErrors[field] && <p id={`company-${field}-error`} className={styles.error}>{state.fieldErrors[field]}</p>;

  return (
    <DeskLetter
      side={
        <>
          <Envelope stamp={<Armchair />} name="Equipe VivaMente" line={isTherapist ? "Quero participar da rede" : "Quero uma indicação"} />
          <Link href="/" className="landing-text-link">Voltar para a VivaMente</Link>
          <aside className="nota">
            <div>
              {isTherapist ? (
                <>
                  <h2>Como é participar</h2>
                  <p>Você ganha uma página própria para apresentar sua trajetória e seus serviços, e recebe por ela os pedidos de contato.</p>
                  <Link href="/sobre">Conhecer a VivaMente</Link>
                </>
              ) : (
                <>
                  <h2>Prefere escolher por conta própria?</h2>
                  <p>Você pode ler os perfis e escrever direto para o terapeuta que quiser.</p>
                  <Link href="/terapeutas">Ver terapeutas</Link>
                </>
              )}
            </div>
          </aside>
        </>
      }
    >
      <h1>Oi, VivaMente.</h1>
      <nav className={styles.toggle} aria-label="Você está aqui porque">
        <Link href="/contato?interesse=atendimento" replace aria-current={isTherapist ? undefined : "page"}>Busco atendimento</Link>
        <Link href="/contato?interesse=terapeuta" replace aria-current={isTherapist ? "page" : undefined}>Sou terapeuta</Link>
      </nav>
      {isMock && (
        <div className="demo-notice">
          <FlaskConical size={18} aria-hidden />
          <p><strong>Ambiente de demonstração</strong><span>O Back real não está configurado nesta instância — nada é enviado de verdade.</span></p>
        </div>
      )}
      <form action={formAction} noValidate className={styles.form}>
        {state.formError && <div role="alert" className={styles.alert}>{state.formError}</div>}

        <div className={styles.line}>
          <div className={styles.phrase}>
            <label htmlFor="company-name">Meu nome é</label>
            <input {...fieldProps("name")} placeholder="seu nome" autoComplete="name" maxLength={LIMITS.name} required />
          </div>
          {fieldError("name")}
        </div>

        <div className={styles.line}>
          <label htmlFor="company-message" className={styles.prompt}>{isTherapist ? "Fale sobre o seu trabalho" : "O que você procura"}</label>
          <textarea {...fieldProps("message", "company-message-hint")} className={styles.ruled} rows={5} placeholder="Escreva aqui, do seu jeito…" maxLength={LIMITS.message} required />
          <p id="company-message-hint" className={styles.hint}>{isTherapist ? "Conte como atende e em quais especialidades." : "Diga se prefere online ou presencial. Evite detalhes de saúde aqui."}</p>
          <FieldCount value={values.message} max={LIMITS.message} />
          {fieldError("message")}
        </div>

        {isTherapist && (
          <div className={styles.line}>
            <div className={styles.phrase}>
              <label htmlFor="company-specialty">Atuo com</label>
              <input {...fieldProps("specialty")} placeholder="sua área (opcional)" maxLength={LIMITS.specialty} />
            </div>
            {fieldError("specialty")}
          </div>
        )}

        <div className={styles.line}>
          <div className={styles.phrase}>
            <label htmlFor="company-email">Me respondam em</label>
            <input {...fieldProps("email")} type="email" placeholder="seu e-mail" autoComplete="email" maxLength={LIMITS.email} required />
          </div>
          {fieldError("email")}
        </div>

        <div className={styles.line}>
          <div className={styles.phrase}>
            <label htmlFor="company-phone">Meu telefone é</label>
            <input {...fieldProps("phone")} type="tel" placeholder="opcional" autoComplete="tel" maxLength={LIMITS.phone} />
          </div>
          {fieldError("phone")}
        </div>

        <p className={styles.legal}>Usamos os dados para responder e, quando você pede uma indicação, encaminhar o contato a um profissional. Leia a <Link href="/privacidade">Política de Privacidade</Link> e os <Link href="/termos">Termos de Uso</Link>. Não envie informações sensíveis na mensagem.</p>
        <SubmitButton label={isTherapist ? "Enviar interesse" : "Enviar solicitação"} />
        <p className={styles.legal}>
          {isTherapist
            ? "Isso é uma manifestação de interesse — não cria conta nem publica um perfil automaticamente."
            : "Isso cria um pedido de contato — não é uma consulta confirmada."}
        </p>
      </form>
    </DeskLetter>
  );
}
