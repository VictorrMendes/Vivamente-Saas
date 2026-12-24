"use client";

import { useActionState, useEffect, useRef, useState, type ChangeEvent } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import type { AvailabilitySlot, PublicService } from "@/lib/api/types";
import { submitAppointmentRequest, type ActionState } from "./actions";
import { FieldCount } from "@/components/field-count";
import { LIMITS } from "@/lib/field-limits";
import styles from "@/components/letter.module.css";

const initialActionState: ActionState = { fieldErrors: {}, formError: null };

// Valores vivem aqui, fora do estado da action — um <form> de Server Action
// é resetado pelo React sempre que a action retorna sem lançar (inclusive em
// erro de validação), então um input sem controle perderia tudo que a
// pessoa digitou. Mesmo padrão do /contato (form.tsx).
type Values = { name: string; email: string; phone: string; service: string; preferredSlot: string; message: string };
const EMPTY_VALUES: Values = { name: "", email: "", phone: "", service: "", preferredSlot: "", message: "" };

type Props = {
  slug: string;
  services: PublicService[];
  slots: AvailabilitySlot[];
};

const STARTERS = [
  "Gostaria de conversar sobre uma primeira consulta.",
  "Prefiro atendimento online.",
  "Quero entender como você trabalha.",
];

function formatSlot(slot: AvailabilitySlot): string {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(slot.starts_at));
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`landing-button ${styles.send}`}
    >
      {pending ? "Enviando..." : "Enviar solicitação"}
    </button>
  );
}

export function AppointmentForm({ slug, services, slots }: Props) {
  const action = submitAppointmentRequest.bind(null, slug);
  const [state, formAction] = useActionState(action, initialActionState);
  const [values, setValues] = useState<Values>(EMPTY_VALUES);

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  // Depois que a action de Server Action retorna (mesmo sem lançar), o React
  // chama form.reset() nativo do browser. Para <input>/<textarea> controlados
  // o próprio React resincroniza o valor, mas para <select> não — o evento
  // 'reset' precisa ser interceptado via listener nativo (o `onReset`
  // sintético do React não chega a tempo, é despachado depois desse reset já
  // ter zerado o <select>). Bloqueando o reset inteiro: todos os campos aqui
  // já são controlados por `values`, então o form.reset() não faz falta.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const preventReset = (event: Event) => event.preventDefault();
    form.addEventListener("reset", preventReset);
    return () => form.removeEventListener("reset", preventReset);
  }, []);

  function addStarter(starter: string) {
    setValues((prev) => ({ ...prev, message: (prev.message ? `${prev.message.trimEnd()} ${starter}` : starter).slice(0, LIMITS.message) }));
  }

  const { fieldErrors } = state;

  return (
    <form ref={formRef} action={formAction} noValidate className={styles.form}>
      {state.formError && <div role="alert" className={styles.alert}>{state.formError}</div>}

      <div className={styles.line}>
        <div className={styles.phrase}>
          <label htmlFor="name">Meu nome é</label>
          <input
            id="name" name="name" type="text" placeholder="seu nome" autoComplete="name" maxLength={LIMITS.name} required
            value={values.name} onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "name-error" : undefined}
          />
        </div>
        {fieldErrors.name && <p id="name-error" className={styles.error}>{fieldErrors.name}</p>}
      </div>

      <div className={styles.line}>
        <label htmlFor="message" className={styles.prompt}>Mensagem</label>
        <div className={styles.starters} role="group" aria-label="Frases para começar">
          {STARTERS.map((starter) => <button key={starter} type="button" onClick={() => addStarter(starter)}>{starter}</button>)}
        </div>
        <textarea
          id="message" name="message" rows={5} placeholder="Escreva aqui, do seu jeito…" maxLength={LIMITS.message} required
          value={values.message} onChange={handleChange}
          aria-invalid={Boolean(fieldErrors.message)}
          aria-describedby={fieldErrors.message ? "message-hint message-error" : "message-hint"}
          className={styles.ruled}
        />
        <p id="message-hint" className={styles.hint}>Uma ou duas frases bastam. Evite detalhes de saúde aqui.</p>
        <FieldCount value={values.message} max={LIMITS.message} />
        {fieldErrors.message && <p id="message-error" className={styles.error}>{fieldErrors.message}</p>}
      </div>

      <div className={styles.line}>
        <div className={styles.phrase}>
          <label htmlFor="email">Me responda em</label>
          <input
            id="email" name="email" type="email" placeholder="seu e-mail" autoComplete="email" maxLength={LIMITS.email} required
            value={values.email} onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "email-error" : undefined}
          />
        </div>
        {fieldErrors.email && <p id="email-error" className={styles.error}>{fieldErrors.email}</p>}
      </div>

      {/* abre sozinho se um campo daqui voltar com erro */}
      <details className={styles.extras} open={Boolean(fieldErrors.phone || fieldErrors.service) || undefined}>
        <summary>P.S. Incluir telefone, atendimento ou horário</summary>
        <div>
          <div className={styles.field}>
            <label htmlFor="phone">Telefone (opcional)</label>
            <input
              id="phone" name="phone" type="tel" autoComplete="tel" maxLength={LIMITS.phone}
              value={values.phone} onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
            />
            {fieldErrors.phone && <p id="phone-error" className={styles.error}>{fieldErrors.phone}</p>}
          </div>

          {services.length > 0 && (
            <div className={styles.field}>
              <label htmlFor="service">Serviço (opcional)</label>
              <select
                id="service" name="service"
                value={values.service} onChange={handleChange}
                aria-invalid={Boolean(fieldErrors.service)}
                aria-describedby={fieldErrors.service ? "service-error" : undefined}
              >
                <option value="">Não sei / quero orientação</option>
                {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
              </select>
              {fieldErrors.service && <p id="service-error" className={styles.error}>{fieldErrors.service}</p>}
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor="preferredSlot">Horário preferido (opcional)</label>
            {slots.length > 0 ? (
              <select id="preferredSlot" name="preferredSlot" value={values.preferredSlot} onChange={handleChange}>
                <option value="">Sem preferência de horário</option>
                {slots.map((slot) => <option key={slot.id} value={slot.starts_at}>{formatSlot(slot)}</option>)}
              </select>
            ) : (
              <p className={styles.hint}>Nenhum horário livre no momento — envie sua solicitação e combinamos um horário por e-mail.</p>
            )}
          </div>
        </div>
      </details>

      <p className={styles.legal}>Seus dados e sua mensagem serão direcionados ao profissional deste perfil para responder ao contato. Leia a <Link href="/privacidade">Política de Privacidade</Link> e os <Link href="/termos">Termos de Uso</Link>. Não envie diagnósticos ou documentos pela mensagem.</p>
      <SubmitButton />
    </form>
  );
}
