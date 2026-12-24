import { Armchair } from "./armchair";
import styles from "./home-hero.module.css";

const stars = [[226, 96, 2.5], [262, 160, 2], [300, 84, 3], [342, 180, 2], [412, 104, 2.5], [430, 156, 2], [214, 152, 2], [280, 119, 1.5], [356, 70, 2], [252, 90, 1.5], [341, 103, 1.5], [295, 172, 1.5]];
const drops = Array.from({ length: 36 }, (_, i) => ({ d: `M${205 + ((i * 61) % 250)} ${60 + ((i * 89) % 300)}l-3 12`, delay: `-${((i * 0.61) % 2.8).toFixed(2)}s` }));

/** Duas poltronas perto da janela. O tempo lá fora segue o data-mood do topo. */
export function WindowScene() {
  return (
    <svg className={styles.scene} viewBox="0 0 640 560" role="img" aria-label="Duas poltronas frente a frente, perto de uma janela">
      <defs>
        <linearGradient id="scene-sky" x2="0" y2="1"><stop className={styles.skyTop} /><stop offset="1" className={styles.skyBottom} /></linearGradient>
        <linearGradient id="scene-mist" x2="0" y2="1">
          <stop stopColor="var(--ridge)" /><stop offset="1" stopColor="var(--mist)" />
        </linearGradient>
        <linearGradient id="scene-clouds" x2="0" y2="1">
          <stop stopColor="#f4f5ef" /><stop offset="1" stopColor="#bacdd1" />
        </linearGradient>
        <radialGradient id="scene-dawn">
          <stop stopColor="var(--glow)" /><stop offset="1" stopColor="#ffdfb5" stopOpacity="0" />
        </radialGradient>
        <path id="scene-pine" d="M0 0v-10h-15l10-18h-7l9-18h-5l9-25 9 25H5l9 18H7l10 18H3V0z" />
        <clipPath id="scene-window"><path d="M190 372V170a130 130 0 0 1 260 0v202z" /></clipPath>
      </defs>
      <path className={styles.floor} d="M-2000 440H3000V900H-2000z" fill="var(--mesa-funda)" />
      <path className={styles.floor} d="M-2000 432H3000v10H-2000z" fill="#fff" opacity=".1" />
      <path d="M178 384V170a142 142 0 0 1 284 0v214z" fill="#e9e2d2" />
      <g clipPath="url(#scene-window)">
        <path d="M180 30h280v350H180z" fill="url(#scene-sky)" />
        <g className={`${styles.stars} ${styles.weather}`} fill="#fff3d6">
          {stars.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} />)}
          <path d="M250 113q1 10 8 11-7 1-8 11-1-10-8-11 7-1 8-11M381 78q1 7 6 8-5 1-6 8-1-7-6-8 5-1 6-8" />
          <path d="M380 114a34 34 0 1 0 23 54 33 33 0 0 1-23-54Z" />
        </g>
        <g className={styles.sun}>
          <ellipse cx="372" cy="150" rx="145" ry="110" fill="url(#scene-dawn)" />
          <circle cx="372" cy="150" r="34" />
        </g>
        <g className={styles.cloud} opacity=".35"><path d="M250 150a22 22 0 0 1 40-8 18 18 0 0 1 28 14 14 14 0 0 1-4 27h-62a17 17 0 0 1-2-33z" /></g>
        <g className={styles.cloud} opacity=".22"><path d="M300 96a16 16 0 0 1 30-5 13 13 0 0 1 20 11 10 10 0 0 1-3 19h-45a12 12 0 0 1-2-25z" /></g>
        <g className={`${styles.overcast} ${styles.weather}`}>
          <path d="M150 85Q192 44 238 82C262 48 317 54 330 93Q362 82 384 105C410 76 453 69 490 92V246H150Z" fill="url(#scene-clouds)" opacity=".55" />
          <path d="M150 108C182 77 218 84 233 108C251 82 293 78 309 110Q336 105 351 132C365 117 381 114 397 120C414 87 459 85 490 104V252H150Z" fill="url(#scene-clouds)" />
        </g>
        <path d="M180 282c60-46 104-34 150-6s86 8 130-22v126H180z" fill="#7f9c7c" />
        <path d="M180 322c54-20 92-12 140 8s90 10 140-12v62H180z" fill="#4c7a66" />
        <path d="M180 352c80-14 170 14 280-6v40H180z" fill="#2c5f50" />
        <g className={`${styles.valley} ${styles.weather}`}>
          <path className={`${styles.birds} ${styles.weather}`} d="M245 140q8-1 13 6 3-9 12-10m6-19q6 0 9 5 3-6 9-7" fill="none" stroke="var(--near)" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M180 200q42-38 79-16t70 12q30-10 54 0t77-29v100H180z" fill="url(#scene-mist)" />
          <path d="M180 232q30 10 75-4t88 8q27 11 58-4t59-4v69H180z" fill="url(#scene-mist)" />
          <path d="M180 274H460V380H180z" fill="var(--lake)" />
          <path d="M180 240c65-11 102 33 176 37-50 6-97 0-176 20z" fill="var(--far)" />
          <path d="M460 234c-34 0-58 37-96 44q47 6 96 6z" fill="var(--far-right)" />
          <path className={styles.reflection} d="M358 283h25m-38 8h32m-16 10h31m-51 10h29" stroke="var(--light)" strokeWidth="3" strokeLinecap="round" />
          <g className={`${styles.pines} ${styles.weather}`} fill="var(--near)">
            <use href="#scene-pine" transform="translate(202 275) scale(.53)" />
            <use href="#scene-pine" transform="translate(223 286) scale(.8)" />
            <use href="#scene-pine" transform="translate(244 294) scale(.52)" />
          </g>
          <path d="M180 267c56-4 85 38 154 39-41 12-92-1-154 29z" fill="var(--near)" />
          <path className={`${styles.pair} ${styles.weather}`} d="M404 310v-19c-20 0-4-44 2-44s20 44 2 44v19zm24-10v-17c-22 0-5-52 2-52s24 52 2 52v17z" fill="var(--near-right)" />
          <path d="M460 278c-42 6-48 48-182 56q75 15 182 28z" fill="var(--near-right)" />
          <path d="M180 314c97 1 144 49 280 20v50H180z" fill="var(--shore)" />
        </g>
        <g className={`${styles.rain} ${styles.weather}`} stroke="#dce8ea" strokeWidth="2" strokeLinecap="round">{drops.map((drop) => <path key={drop.d} d={drop.d} style={{ animationDelay: drop.delay }} />)}</g>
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
