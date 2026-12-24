import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PublicProfessional, PublicService } from "@/lib/api/types";
import { Armchair } from "./armchair";
import { ProfessionalPortrait } from "./professional-portrait";
import styles from "./professional-storefront.module.css";

const modalityLabels: Record<PublicService["modality"], string> = {
  ONLINE: "Online", IN_PERSON: "Presencial", BOTH: "Online ou presencial",
};

const questions = [
  ["Preciso saber qual atendimento escolher?", "Não. Você pode enviar uma solicitação sem escolher um serviço ou horário. Conte brevemente o que procura e converse com o profissional sobre as possibilidades."],
  ["A solicitação já confirma minha consulta?", "Ainda não. O formulário inicia o contato. A consulta só fica confirmada depois que você e o profissional combinam os detalhes."],
  ["Como conhecer os detalhes do atendimento?", "Explore a apresentação e a modalidade de cada atendimento. Para tirar outras dúvidas e combinar os detalhes, converse diretamente com o profissional antes de confirmar."],
];

const sections = [["sobre", "Apresentação"], ["servicos", "Atendimentos"], ["duvidas", "Dúvidas"], ["como-funciona", "Como começar"]];

export function ProfessionalStorefront({ professional }: { professional: PublicProfessional }) {
  const contactHref = `/${encodeURIComponent(professional.slug)}/agendar`;
  return (
    <div className={styles.storefront}>
      <section className={`mesa ${styles.top}`} aria-labelledby="profile-heading">
        <div className={`landing-container ${styles.topGrid}`}>
          <div className={styles.portrait}>
            <ProfessionalPortrait name={professional.full_name} photoUrl={professional.photo_url} />
          </div>
          <div className={styles.info} data-reveal>
            <h1 id="profile-heading">{professional.full_name}</h1>
            {professional.registration && <p className={styles.registration}>{professional.registration}</p>}
            {professional.specialties.length > 0 && (
              <ul className={styles.tags} aria-label="Áreas de atuação">
                {professional.specialties.map((specialty) => <li key={specialty.id}>{specialty.name}</li>)}
              </ul>
            )}
            <Link href={contactHref} className="landing-button">Quero conversar <ArrowUpRight size={18} aria-hidden /></Link>
          </div>
          <Link href={contactHref} className={styles.envelope} aria-label={`Escrever uma mensagem para ${professional.full_name}`}>
            <span className={`selo ${styles.stamp}`} aria-hidden><Armchair /></span>
            <svg className={styles.postmark} viewBox="0 0 110 50" aria-hidden="true">
              <circle cx="24" cy="25" r="22" /><circle cx="24" cy="25" r="15" /><path d="M50 14q10-8 20 0t20 0t18 0M50 26q10-8 20 0t20 0t18 0M50 38q10-8 20 0t20 0t18 0" />
            </svg>
            <span className={styles.address}><span>Para</span><b>{professional.full_name}</b><span>Escrever uma mensagem →</span></span>
          </Link>
        </div>
      </section>

      <div className="mesa mesa-funda">
        <div className={`landing-container ${styles.body}`}>
          <div className={`papel ${styles.sheet}`}>
            <nav className={styles.index} aria-label="Explore o perfil">
              {sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
            </nav>

            <section id="sobre" className="section-anchor" aria-labelledby="about-heading">
              <h2 id="about-heading">Apresentação</h2>
              <p className={styles.bio}>{professional.bio || "Conheça o trabalho deste profissional em uma primeira conversa. Tire suas dúvidas sobre os atendimentos e as possibilidades de cuidado."}</p>
            </section>

            <section id="servicos" className="section-anchor" aria-labelledby="services-heading">
              <h2 id="services-heading">Atendimentos</h2>
              {professional.services.length > 0 ? (
                <ul className={styles.services}>
                  {professional.services.map((service) => (
                    <li key={service.id}>
                      <span className={styles.modality}>{modalityLabels[service.modality]}</span>
                      <h3>{service.name}</h3>
                      {service.description && <p>{service.description}</p>}
                      <Link href={contactHref} aria-label={`Quero saber mais sobre ${service.name}`}>Quero saber mais <ArrowUpRight size={16} aria-hidden /></Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={styles.emptyServices}>
                  <p>Os atendimentos ainda não foram publicados. Você pode conversar com o profissional para conhecer as possibilidades.</p>
                  <Link href={contactHref} className="landing-text-link">Pedir informações <ArrowUpRight size={17} aria-hidden /></Link>
                </div>
              )}
            </section>

            <section id="duvidas" className="section-anchor" aria-labelledby="faq-heading">
              <h2 id="faq-heading">Dúvidas</h2>
              <div className="faq-list">
                {questions.map(([question, answer]) => <details key={question}><summary>{question}<span className="faq-indicator" aria-hidden>+</span></summary><p>{answer}</p></details>)}
              </div>
            </section>
          </div>

          <aside id="como-funciona" className={`section-anchor ${styles.note}`} aria-labelledby="process-heading">
            <h2 id="process-heading">Como começar</h2>
            <ol>
              <li><b>Conte o que procura.</b> Envie uma solicitação. Serviço e horário de preferência são opcionais.</li>
              <li><b>Converse com o profissional.</b> Alinhe modalidade, disponibilidade e suas dúvidas sobre o atendimento.</li>
              <li><b>Combinem o encontro.</b> A consulta fica confirmada quando os detalhes forem acordados entre vocês.</li>
            </ol>
            <Link href={contactHref} className="landing-button">Solicitar atendimento <ArrowUpRight size={18} aria-hidden /></Link>
            <p>Enviar uma solicitação não confirma uma consulta.</p>
          </aside>
        </div>
      </div>
    </div>
  );
}
