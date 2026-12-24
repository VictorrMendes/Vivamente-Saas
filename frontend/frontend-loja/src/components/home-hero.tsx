"use client";

import { useState } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { WindowScene } from "./window-scene";
import styles from "./home-hero.module.css";

const moods = [
  { id: "ansiedade", label: "Ansiedade", reply: "Quando a cabeça não desliga, conversar ajuda a organizar." },
  { id: "trabalho", label: "Cansaço do trabalho", reply: "Cansaço que não passa com o fim de semana merece atenção." },
  { id: "perda", label: "Uma perda", reply: "Não existe prazo para sentir. Dá para ir no seu ritmo." },
  { id: "relacoes", label: "Relacionamentos", reply: "Vale olhar com calma para o que tem se repetido." },
  { id: "nsei", label: "Não sei dizer", reply: "Tudo bem não saber. Podemos indicar alguém para começar." },
];

/**
 * A escolha é dado sensível: só muda o desenho e a frase. Não vai para o
 * servidor, para a URL nem para o armazenamento do navegador.
 */
export function HomeHero() {
  const [mood, setMood] = useState<(typeof moods)[number]>();

  return (
    <section className={`mesa ${styles.hero}`} data-mood={mood?.id} aria-labelledby="company-title">
      <div className={`landing-container ${styles.grid}`}>
        <div className={styles.copy} data-reveal>
          <h1 id="company-title" className={styles.title}>Cuidar começa com uma boa conexão.</h1>
          <p className={styles.description}>Entre quem busca acolhimento e quem escolheu cuidar, existe um encontro. A VivaMente ajuda esse encontro a acontecer.</p>
          <p id="mood-question" className={styles.question}>O que trouxe você aqui?</p>
          <div className={styles.moods} role="group" aria-labelledby="mood-question">
            {moods.map((item) => (
              <button key={item.id} type="button" aria-pressed={mood?.id === item.id} onClick={() => setMood(item)}>{item.label}</button>
            ))}
          </div>
          <p className={styles.reply} aria-live="polite">{mood?.reply}</p>
          <div className="landing-actions">
            <a className="landing-button" href="#para-voce">Busco atendimento <ArrowUpRight size={18} aria-hidden /></a>
            <a className="landing-text-link" href="#para-terapeutas">Sou terapeuta <ArrowRight size={17} aria-hidden /></a>
          </div>
        </div>
        <WindowScene />
      </div>
    </section>
  );
}
