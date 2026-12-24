import type { Metadata } from "next";
import Link from "next/link";
import { loadPublicProfessional, backendErrorMessage } from "@/lib/api/professionals";
import { getAvailableSlots } from "@/lib/api/availability";
import { DeskLetter, Envelope } from "@/components/letter";
import { ProfessionalPortrait } from "@/components/professional-portrait";
import styles from "@/components/letter.module.css";
import { AppointmentForm } from "./form";

type Props = {
  params: Promise<{ slug: string }>;
};

// "Dra. Ana Teste" vira "Ana": o tratamento nao e nome.
const firstName = (fullName: string) =>
  fullName.split(/\s+/).find((word) => !word.endsWith(".") && !/^(dra?|prof[a]?)$/i.test(word)) ?? fullName;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: "Solicitar atendimento",
    alternates: { canonical: `/${slug}/agendar` },
  };
}

export default async function AgendarPage({ params }: Props) {
  const { slug } = await params;
  const result = await loadPublicProfessional(slug);

  if (!result.ok) {
    return (
      <div className="mesa">
        <div className="landing-container py-16">
          <div className={`papel mx-auto max-w-2xl ${styles.paper}`}>
            <div role="alert" className={styles.alert}>{backendErrorMessage(result.reason)}</div>
          </div>
        </div>
      </div>
    );
  }

  const { professional } = result;
  // Horários são um extra do formulário, não um bloqueio: se a busca falhar,
  // a solicitação ainda pode ser enviada sem preferência de horário.
  const slots = await getAvailableSlots(slug).catch(() => []);

  return (
    <DeskLetter
      side={
        <>
          <Envelope
            stamp={<ProfessionalPortrait name={professional.full_name} photoUrl={professional.photo_url} avatar={professional.avatar} />}
            name={professional.full_name}
            line={professional.registration}
          />
          <Link href={`/${encodeURIComponent(professional.slug)}`} className="landing-text-link">Rever o perfil</Link>
          <aside className="nota">
            <div>
              <h2>Depois de enviar</h2>
              <p>O profissional entra em contato para combinar os próximos passos.</p>
              <p>A consulta só fica marcada quando vocês dois confirmarem.</p>
            </div>
          </aside>
        </>
      }
    >
      <h1>Oi, {firstName(professional.full_name)}.</h1>
      <p className={styles.intro}>
        Solicitar atendimento com {professional.full_name}. Isso cria uma solicitação de contato — não é uma consulta
        confirmada.
      </p>
      <AppointmentForm slug={slug} services={professional.services} slots={slots} />
    </DeskLetter>
  );
}
