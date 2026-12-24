import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, MessageCircle } from "lucide-react";
import { Armchair } from "@/components/armchair";
import { FeaturedTherapists } from "@/components/featured-therapists";
import { HomeHero } from "@/components/home-hero";
import { LetterBranch, Postmark } from "@/components/letter";
import { loadProfessionalsCatalog } from "@/lib/api/professionals-catalog";

// Os retratos vêm do Back; a página é refeita no máximo a cada minuto.
export const revalidate = 60;

/** Os quatro cadastros mais recentes. Sem resposta, a home fica sem a seção, e não fora do ar. */
async function loadFeatured() {
  const result = await loadProfessionalsCatalog({ page: 1 });
  if (result.ok) return result.catalog.data.slice(0, 4);
  console.error(`[home] seção "Quem atende" oculta: catálogo ${result.reason}`);
  return [];
}

export const metadata: Metadata = {
  title: { absolute: "VivaMente Terapias | Conexões que acolhem" },
  description: "Conheça a VivaMente: conectamos pessoas em busca de atendimento a profissionais da área terapêutica. Encontre seu caminho de cuidado ou venha fazer parte.",
  alternates: { canonical: "/" },
};

const patientSteps = [
  { title: "Conte o que você procura", text: "Você pode começar com uma conversa sobre o atendimento que está buscando." },
  { title: "Conheça as possibilidades", text: "A VivaMente ajuda a encontrar um caminho entre os profissionais da nossa rede." },
  { title: "Dê o próximo passo", text: "Conheça o profissional, tire suas dúvidas e combine os detalhes do atendimento." },
];

const questions = [
  { question: "Ainda não sei qual profissional procurar. Por onde começo?", answer: "Você não precisa chegar com todas as respostas. A proposta da VivaMente é aproximar você dos profissionais da nossa rede e ajudar a encontrar um caminho para o atendimento que procura." },
  { question: "Posso entrar em contato diretamente com um terapeuta?", answer: "Sim. Se você recebeu o link de um profissional, pode conhecer seu perfil, consultar os serviços e enviar uma solicitação diretamente pela página dele." },
  { question: "Enviar uma solicitação confirma uma consulta?", answer: "Não. A solicitação é o início de uma conversa. O profissional entra em contato para alinhar os detalhes e confirmar o atendimento com você." },
  { question: "Sou terapeuta. Como posso fazer parte?", answer: "Apresente seu trabalho à equipe VivaMente para conhecer as possibilidades de participação. O interesse em fazer parte é diferente de uma solicitação de atendimento como paciente." },
];

export default async function Home() {
  const featured = await loadFeatured();
  return (
    <div className="company-landing">
      <HomeHero />

      <section id="a-vivamente" className="company-purpose mesa section-anchor" aria-labelledby="purpose-title">
        <div className="landing-container letter-stack" data-reveal="letter">
          <div className="papel carta">
            <span className="selo selo-marca" aria-hidden="true"><span className="brand-symbol"><span /><span /></span></span>
            <Postmark className="letter-postmark" />
            <h2 id="purpose-title" className="section-title">Cuidar também é conectar.</h2>
            <div className="purpose-description">
              <p>Toda pessoa tem uma história. E toda história merece ser escutada.</p>
              <p>Na VivaMente, aproximamos quem busca acolhimento de quem escolheu cuidar. Criamos um espaço para que esse encontro aconteça de forma simples, humana e respeitosa.</p>
            </div>
            <p className="letter-signoff">Com carinho,</p>
            <svg className="letter-signature" viewBox="0 0 218 58" role="img" aria-label="VivaMente">
              <path pathLength="1" d="M4 21C23 -1 22 12 20 42Q34 13 46 5" />
              <path pathLength="1" d="M41 26C29 49 44 40 51 25C48 51 67 32 64 24C61 30 68 30 78 25C70 27 64 42 71 40Q76 39 83 25C74 47 86 42 97 26C110 7 114 2 110 14L101 40Q122 10 126 10L119 38C133 18 149 0 143 14C129 48 137 42 149 34C163 22 152 22 147 32C141 45 155 42 168 25L162 40Q185 12 177 32C169 50 188 31 198 13C186 32 179 50 198 34C210 22 199 23 195 34C191 45 205 40 214 32" />
              <path pathLength="1" d="M44 19l1-2M181 24l26-4M52 51Q123 41 188 48" />
            </svg>
            <LetterBranch className="letter-branch" />
          </div>
        </div>
      </section>

      <FeaturedTherapists professionals={featured} />

      <section id="para-voce" className="mesa mesa-funda section-anchor" aria-labelledby="patient-title">
        <div className="landing-container audience-section">
          <div className="audience-intro" data-reveal>
            <h2 id="patient-title" className="section-title">O primeiro passo<br />não precisa ser<br />sozinho.</h2>
            <p className="section-description">Cada pessoa chega com uma história. Se você procura uma consulta e ainda não sabe com quem conversar, a VivaMente pode ajudar a conhecer os profissionais da nossa rede.</p>
            <Link href="/contato?interesse=atendimento" className="landing-button">Quero uma indicação <ArrowUpRight size={18} aria-hidden /></Link>
            <p className="nota"><MessageCircle size={18} aria-hidden /> Um pedido de atendimento abre uma conversa. A consulta é confirmada depois, com o profissional.</p>
          </div>
          <ol id="como-funciona" className="papel patient-steps section-anchor">
            {patientSteps.map((step, index) => (
              <li key={step.title} data-reveal><span className="step-number" aria-hidden="true">{index + 1}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></li>
            ))}
          </ol>
        </div>
      </section>

      <section id="para-terapeutas" className="therapist-invitation mesa section-anchor" aria-labelledby="therapist-title">
        <div className="landing-container" data-reveal>
          <div className="papel invitation-layout">
            <div className="postal-texto">
              <h2 id="therapist-title" className="section-title">Seu trabalho merece<br />novas conexões.</h2>
              <p className="section-description">Você é terapeuta e se identifica com o propósito da VivaMente? Conheça uma rede que aproxima seu trabalho de quem está buscando atendimento.</p>
              <Link href="/contato?interesse=terapeuta" className="landing-button">Quero fazer parte <ArrowUpRight size={18} aria-hidden /></Link>
            </div>
            <div className="postal-verso">
              <span className="selo selo-poltrona"><Armchair /></span>
              <p className="postal-para">Para quem escolheu cuidar</p>
              <div className="invitation-features">
                <div><h3>Um espaço para sua identidade</h3><p>Uma página própria para apresentar sua trajetória, suas especialidades e seus serviços.</p></div>
                <div><h3>Um primeiro contato mais simples</h3><p>Receba solicitações de pessoas que conheceram seu trabalho e querem conversar.</p></div>
                <div><h3>Organização para o dia a dia</h3><p>Tenha seus contatos e atendimentos reunidos na plataforma VivaMente.</p></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="perguntas" className="mesa mesa-funda section-anchor" aria-labelledby="faq-title">
        <div className="landing-container faq-section" data-reveal>
          <h2 id="faq-title" className="section-title">Vamos esclarecer<br />algumas dúvidas?</h2>
          <div className="papel faq-list">{questions.map(({ question, answer }) => <details key={question}><summary>{question}<span className="faq-indicator" aria-hidden>+</span></summary><p>{answer}</p></details>)}</div>
        </div>
        <p className="landing-container company-signoff">Uma conexão de cada vez.</p>
      </section>
    </div>
  );
}
