import { Armchair } from "./armchair";
import styles from "./home-hero.module.css";

const stars = [[226, 96, 2.5], [262, 160, 2], [300, 84, 3], [342, 200, 2], [412, 92, 2.5], [430, 190, 2], [214, 190, 2], [394, 240, 2.5]];
const drops = Array.from({ length: 36 }, (_, i) => ({ d: `M${205 + ((i * 61) % 250)} ${60 + ((i * 89) % 300)}l-4 14`, delay: `-${((i * 0.137) % 0.9).toFixed(2)}s` }));

/** Duas poltronas perto da janela. O tempo lá fora segue o data-mood do topo. */
export function WindowScene() {
  return (
    <svg className={styles.scene} viewBox="0 0 640 560" role="img" aria-label="Duas poltronas frente a frente, perto de uma janela">
      <defs>
        <linearGradient id="scene-sky" x2="0" y2="1"><stop className={styles.skyTop} /><stop offset="1" className={styles.skyBottom} /></linearGradient>
        <clipPath id="scene-window"><path d="M190 372V170a130 130 0 0 1 260 0v202z" /></clipPath>
      </defs>
      <path className={styles.floor} d="M-2000 440H3000V900H-2000z" fill="var(--mesa-funda)" />
      <path className={styles.floor} d="M-2000 432H3000v10H-2000z" fill="#fff" opacity=".1" />
      <path d="M178 384V170a142 142 0 0 1 284 0v214z" fill="#e9e2d2" />
      <g clipPath="url(#scene-window)">
        <path d="M180 30h280v350H180z" fill="url(#scene-sky)" />
        <g className={`${styles.stars} ${styles.weather}`} fill="#fff3d6">{stars.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}</g>
        <g className={styles.sun}><circle cx="372" cy="150" r="34" /></g>
        <g className={styles.cloud} opacity=".35"><path d="M250 150a22 22 0 0 1 40-8 18 18 0 0 1 28 14 14 14 0 0 1-4 27h-62a17 17 0 0 1-2-33z" /></g>
        <g className={styles.cloud} opacity=".22"><path d="M300 96a16 16 0 0 1 30-5 13 13 0 0 1 20 11 10 10 0 0 1-3 19h-45a12 12 0 0 1-2-25z" /></g>
        <path d="M180 282c60-46 104-34 150-6s86 8 130-22v126H180z" fill="#7f9c7c" />
        <path d="M180 322c54-20 92-12 140 8s90 10 140-12v62H180z" fill="#4c7a66" />
        <path d="M180 352c80-14 170 14 280-6v40H180z" fill="#2c5f50" />
        <g className={`${styles.rain} ${styles.weather}`} stroke="#dce8ea" strokeWidth="2" strokeLinecap="round">{drops.map((drop) => <path key={drop.d} d={drop.d} style={{ animationDelay: drop.delay }} />)}</g>
        <g className={`${styles.fog} ${styles.weather}`} fill="#eef0ea">
          <rect x="180" y="190" width="290" height="46" rx="23" opacity=".55" /><rect x="200" y="260" width="290" height="60" rx="30" opacity=".7" /><rect x="150" y="330" width="330" height="52" rx="26" opacity=".85" />
        </g>
      </g>
      <path d="M320 40v332M190 218h260" stroke="#e9e2d2" strokeWidth="9" />
      <path d="M164 372h312v16H164z" fill="#f6f0e2" />
      <path d="M164 388h312v6H164z" opacity=".22" />
      <path d="M214 442h230l96 118H190z" fill="#f0c988" opacity=".17" />
      <ellipse cx="320" cy="512" rx="300" ry="38" fill="#c08a3e" opacity=".5" />
      <ellipse cx="320" cy="512" rx="262" ry="30" fill="none" stroke="#f3d9a6" strokeWidth="3" opacity=".5" />
      <ellipse cx="150" cy="508" rx="104" ry="13" opacity=".3" /><ellipse cx="500" cy="508" rx="104" ry="13" opacity=".3" /><ellipse cx="322" cy="512" rx="50" ry="8" opacity=".3" />
      <g className={styles.chairLeft}><Armchair x={33} y={304} width={234} height={207} /></g>
      <g className={styles.chairRight}><Armchair x={373} y={304} width={234} height={207} color="#c3a77b" shade="#aa8e64" /></g>
      <path d="M322 424v84M298 512l24-14 24 14" stroke="#4a3219" strokeWidth="7" fill="none" strokeLinecap="round" />
      <ellipse cx="322" cy="422" rx="58" ry="11" fill="#7a5328" /><ellipse cx="322" cy="418" rx="58" ry="11" fill="#a97a41" />
      <path d="M284 392h24v18a7 7 0 0 1-7 7h-10a7 7 0 0 1-7-7z" fill="#fff" />
      <path d="M308 396c10-1 10 13 0 12" fill="none" stroke="#fff" strokeWidth="4" />
      <path d="M338 392h24v18a7 7 0 0 1-7 7h-10a7 7 0 0 1-7-7z" fill="#cfe0d8" />
      <path d="M338 396c-10-1-10 13 0 12" fill="none" stroke="#cfe0d8" strokeWidth="4" />
      <g className={styles.steam} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round"><path d="M294 384c-7-9 7-13 0-24" /><path d="M350 384c-7-9 7-13 0-24" /><path d="M322 380c-7-9 7-13 0-24" /></g>
      <g className={styles.leaves}>
        <path d="M596 398c-50-40-62-100-40-136 34 24 50 76 40 136z" fill="#6fa287" />
        <path d="M600 398c-14-70 4-130 44-150 18 48 2 108-44 150z" fill="#8fbe9f" />
        <path d="M604 400c8-46 36-78 78-82 0 42-30 74-78 82z" fill="#5a8e74" />
      </g>
      <path d="M564 396h76l-10 92a10 10 0 0 1-10 9h-36a10 10 0 0 1-10-9z" fill="#c97f52" />
      <path d="M564 396h30l2 101h-12a10 10 0 0 1-10-9z" fill="#dd9a6e" />
      <path d="M558 388h88v16h-88z" fill="#e3a67d" />
    </svg>
  );
}
