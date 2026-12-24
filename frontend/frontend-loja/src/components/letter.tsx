import type { ReactNode } from "react";
import Link from "next/link";
import styles from "./letter.module.css";

export function Postmark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 110 50" aria-hidden="true">
      <circle cx="24" cy="25" r="22" /><circle cx="24" cy="25" r="15" /><path d="M50 14q10-8 20 0t20 0t18 0M50 26q10-8 20 0t20 0t18 0M50 38q10-8 20 0t20 0t18 0" />
    </svg>
  );
}

export function LetterBranch({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 220 220" aria-hidden="true">
      <path d="M220 0C160 50 120 100 60 190" fill="none" stroke="#6fa892" strokeWidth="5" strokeLinecap="round" />
      <path fill="#4f8a75" d="M178 36c-40-20-70-4-76 14 26 16 56 12 76-14zM140 80c-42-6-62 18-62 36 30 6 54-6 62-36zM106 124c-36 6-48 32-42 48 28-2 44-20 42-48z" />
      <path fill="#6fa892" d="M188 30c14 40-4 66-24 70-14-24-6-52 24-70zM148 74c8 40-12 62-32 64-8-24 2-48 32-64z" />
    </svg>
  );
}

type EnvelopeProps = {
  stamp: ReactNode;
  name: string;
  line: string;
  href?: string;
  label?: string;
  className?: string;
};

/** Envelope de correio aereo. Com `href`, o envelope inteiro e o link. */
export function Envelope({ stamp, name, line, href, label, className = "" }: EnvelopeProps) {
  const content = (
    <>
      <span className={`selo ${styles.stamp}`} aria-hidden>{stamp}</span>
      <Postmark className={styles.postmark} />
      <span className={styles.address}><span>Para</span><b>{name}</b><span>{line}</span></span>
    </>
  );
  const classes = `${styles.envelope} ${className}`;
  return href ? <Link href={href} aria-label={label} className={classes}>{content}</Link> : <div className={classes}>{content}</div>;
}

/** A mesa com a folha onde se escreve; `side` fica ao lado dela. */
export function DeskLetter({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className={`mesa ${styles.desk}`}>
      <LetterBranch className={styles.branch} />
      <div className={`landing-container ${styles.grid}`}>
        <div className={styles.side}>
          {side}
          <svg className={styles.cup} viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="96" cy="108" r="80" fill="#0004" /><circle cx="92" cy="100" r="80" fill="#e9e2d0" /><circle cx="92" cy="100" r="62" fill="#d8cfb8" />
            <rect x="140" y="86" width="52" height="28" rx="14" fill="none" stroke="#f6f1e4" strokeWidth="12" />
            <circle cx="92" cy="100" r="54" fill="#f6f1e4" /><circle cx="92" cy="100" r="43" fill="#b9702f" />
            <path d="M66 86a30 30 0 0 1 34-14" fill="none" stroke="#e3a863" strokeWidth="7" strokeLinecap="round" />
            <g className={styles.steam} fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round"><path d="M80 92c-12-14 12-22 0-38" /><path d="M106 100c-12-14 12-22 0-38" /></g>
          </svg>
        </div>
        <div className={styles.column}>
          <div className={`papel ${styles.paper}`}>
            {children}
            <svg className={styles.pen} viewBox="0 0 30 320" aria-hidden="true">
              <rect x="9" y="8" width="18" height="246" rx="9" fill="#0004" /><rect x="5" width="18" height="246" rx="9" fill="#c08a3e" />
              <rect x="5" width="7" height="246" rx="3" fill="#d9a256" /><rect x="5" y="196" width="18" height="8" fill="#f6f1e4" />
              <path d="M5 246h18l-9 62z" fill="#e9e2d0" /><path d="M11 288l3 20 3-20z" fill="#16211d" /><rect x="20" y="14" width="6" height="90" rx="3" fill="#f6f1e4" />
            </svg>
          </div>
          <p className={styles.emergency}>Este canal não é para emergências. Se precisar de ajuda agora, ligue <a href="tel:188">188 (CVV)</a> ou <a href="tel:192">192 (SAMU)</a>.</p>
        </div>
      </div>
    </div>
  );
}

/** Depois do envio: a folha entra no envelope, que e lacrado. */
export function SentLetter({ children }: { children: ReactNode }) {
  return (
    <div className={`mesa ${styles.desk}`}>
      <div className={`landing-container ${styles.sent}`}>
        <div className={styles.flying} aria-hidden="true">
          <svg viewBox="0 0 360 300">
            <rect x="20" y="110" width="320" height="180" rx="6" fill="#bfaf8b" />
            <path className={styles.flapOpen} d="M20 110L180 14 340 110Z" fill="#d5c6a3" />
            <g className={styles.folded}><rect x="46" y="30" width="268" height="156" rx="4" fill="#fbf6ea" /><path d="M70 62h120M70 86h212M70 110h212M70 134h150" stroke="#b9ad92" strokeWidth="6" strokeLinecap="round" /></g>
            <path d="M20 110L180 215 340 110V284a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6Z" fill="#efe6d0" />
            <path d="M20 288L150 195M340 288L210 195" stroke="#d5c6a3" strokeWidth="3" />
            <path className={styles.flapClose} d="M20 110h320L180 215Z" fill="#e3d6b8" />
          </svg>
          <span className={styles.seal}>VM</span>
        </div>
        {children}
      </div>
    </div>
  );
}
