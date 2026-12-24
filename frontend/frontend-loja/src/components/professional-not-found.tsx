import Link from "next/link";
import { Armchair } from "./armchair";
import { MissingProfile } from "./layout/missing-profile";
import { Envelope } from "./letter";
import styles from "./professional-not-found.module.css";

export function ProfessionalNotFound() {
  return (
    <div className={`mesa ${styles.desk}`}>
      <MissingProfile />
      <div className={`landing-container ${styles.content}`}>
        {/* o endereco nao existe: a carta volta carimbada */}
        <div className={styles.returned} aria-hidden="true">
          <Envelope stamp={<Armchair />} name="Endereço desconhecido" line="" />
          <span className={styles.mark}>Devolvido</span>
        </div>
        <h1>Terapeuta não encontrado</h1>
        <p>Esse perfil não existe ou não está mais disponível.</p>
        <div className={styles.actions}>
          <Link href="/terapeutas" className="landing-button">Ver terapeutas</Link>
          <Link href="/contato?interesse=atendimento" className="landing-text-link">Pedir indicação</Link>
        </div>
      </div>
    </div>
  );
}
