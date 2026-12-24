import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PublicProfessionalCatalogItem } from "@/lib/api/types";
import { ProfessionalPortrait } from "./professional-portrait";
import styles from "./featured-therapists.module.css";

export function FeaturedTherapists({ professionals }: { professionals: PublicProfessionalCatalogItem[] }) {
  if (professionals.length === 0) return null;
  return (
    <section className={`mesa ${styles.people}`} aria-labelledby="featured-title">
      <div className="landing-container">
        <h2 id="featured-title" className="section-title" data-reveal>Quem atende</h2>
        <ul className={styles.list}>
          {professionals.map((professional) => (
            <li key={professional.slug} data-reveal>
              <Link href={`/${professional.slug}`} className={styles.card}>
                <div className={styles.portrait}><ProfessionalPortrait name={professional.full_name} photoUrl={professional.photo_url} avatar={professional.avatar} /></div>
                <h3>{professional.full_name}</h3>
                <p>{professional.specialties.slice(0, 2).map((specialty) => specialty.name).join(" · ")}</p>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/terapeutas" className="landing-button">Ver todos os terapeutas <ArrowUpRight size={18} aria-hidden /></Link>
      </div>
    </section>
  );
}
