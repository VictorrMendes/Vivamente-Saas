// Desenho do terapeuta: pessoa na poltrona com um caderno aberto (ADR 0004).
// Usado pela Loja e pela Plataforma. O Back guarda só as seis escolhas, e cada número é a
// posição nas listas abaixo: opção nova entra no FIM, e a quantidade muda junto em
// backend/back/apps/professionals/validators.py (AVATAR_OPTIONS).
// O resultado vai para innerHTML: só entram textos deste arquivo, nunca do usuário.

// curto de lado, longo, coque, cacheado, curto repicado
const HAIR_BACK = [
  '',
  '<path d="M54 84c0-44 92-44 92 0v66c-14 12-78 12-92 0z"/>',
  '<circle cx="100" cy="30" r="19"/>',
  '<circle cx="100" cy="56" r="40"/><circle cx="64" cy="74" r="26"/><circle cx="136" cy="74" r="26"/><circle cx="58" cy="102" r="22"/><circle cx="142" cy="102" r="22"/>',
  '',
];
const HAIR_TOP = [
  '<path d="M62 84c-6-52 82-54 76 0-6-16-14-22-26-24-18 6-40 4-50 24z"/>',
  '<path d="M60 92c-4-54 84-58 80 0-10-10-24-20-32-34-8 16-28 24-48 34z"/>',
  '<path d="M61 84c0-50 78-50 78 0-12-24-66-24-78 0z"/>',
  '<path d="M64 78c6-32 66-32 72 0-18-16-54-16-72 0z"/>',
  '<path d="M62 80c-4-46 72-50 76-4-20 0-36-6-46-16-6 12-16 18-30 20z"/>',
];
// sem barba, com barba (na cor do cabelo)
const BEARD = ['', '<path data-beard="" d="M64 98c2 48 70 48 72 0-6 16-14 20-24 18-8-3-16-3-24 0-10 2-18-2-24-18z"/>'];
// do mais claro ao mais escuro
const SKIN = ['#e8bc98', '#dda982', '#c68b64', '#a9714c', '#8a5a3c', '#6b432e'];
// preto, castanho escuro, castanho, loiro, ruivo, grisalho
const HAIR_COLOR = ['#15100e', '#3a241b', '#6e4a2c', '#b98a4e', '#8e3f24', '#8d8a86'];
// verde, mostarda, terracota, vinho, azul, areia
const OUTFIT = ['#1f5548', '#c08a3e', '#8e4b3a', '#7b4a5b', '#355f7a', '#c9b79a'];
// [assento, sombra, calça, fundo]: oliva, terracota, musgo, areia
const CHAIR = [
  ['#8a8a4f', '#73723d', '#1f3b30', '#e9c98f'],
  ['#a96244', '#8d4e36', '#3f2a20', '#b9d2c6'],
  ['#5c6e43', '#4a5a34', '#ebd3a9', '#ead9b8'],
  ['#c3a77b', '#aa8e64', '#f1e0c0', '#2f6b5b'],
];

const LISTS = { hair: HAIR_TOP, beard: BEARD, skin: SKIN, hair_color: HAIR_COLOR, outfit: OUTFIT, chair: CHAIR };

const isChoice = (value) =>
  typeof value === 'object' && value !== null &&
  Object.entries(LISTS).every(([key, list]) => Number.isInteger(value[key]) && value[key] >= 0 && value[key] < list.length);

export function chairMarkup(color, shade) {
  const arm = `<path d="M44 302C40 266 92 264 97 298L108 400C110 416 101 422 89 422H72C59 422 53 411 51 393Z" fill="${color}"/><path d="M97 298L108 400C110 416 101 422 89 422L80 300Z" opacity=".08"/>`;
  return (
    '<path d="M110 418l-6 40h9l9-40zM274 418l6 40h-9l-9-40z" fill="#5c3520" opacity=".45"/>' +
    '<path d="M80 416h17l-9 52h-9zM304 416h-17l9 52h9z" fill="#6e3f27"/>' +
    `<path d="M72 358V278C72 228 108 204 150 204h84c42 0 78 24 78 74v80z" fill="${shade}"/>` +
    `<rect x="92" y="354" width="200" height="44" rx="20" fill="${color}"/>` +
    `<rect x="78" y="388" width="228" height="34" rx="15" fill="${shade}"/>` +
    `${arm}<g transform="matrix(-1 0 0 1 384 0)">${arm}</g>`
  );
}

export const closedBookMarkup =
  '<g data-book="" transform="rotate(-6 192 358)"><rect x="146" y="338" width="92" height="30" rx="4" fill="#5b3425"/><rect x="152" y="360" width="82" height="7" fill="#f4e5c6"/><path d="M206 338v22" stroke="#e0a052" stroke-width="5"/></g>';

export function avatarDrawing(value) {
  if (!isChoice(value)) return null;
  const skin = SKIN[value.skin];
  const hair = HAIR_COLOR[value.hair_color];
  const clothes = OUTFIT[value.outfit];
  const [chair, shade, pants, background] = CHAIR[value.chair];
  const beard = value.beard === 1;
  const head = 'transform="translate(89 25) scale(1.03)"';
  const hand = `<path d="M126 282c4-9 20-9 24-1v17c-4 8-18 9-24 1z" fill="${skin}"/><path d="M138 287h12M138 294h11" stroke="#000" opacity=".16" stroke-width="2" stroke-linecap="round"/>`;
  const legs = 'M122 336c0-22 28-34 70-34s72 14 72 38v20c0 13-10 18-26 18H146c-14 0-24-8-24-22z';
  const markup =
    // fundo mais largo que o desenho: cobre as sobras num quadro que não é 4:5
    `<rect x="-384" width="1152" height="480" fill="${background}"/>` +
    chairMarkup(chair, shade) +
    `<g ${head}><g fill="${hair}">${HAIR_BACK[value.hair]}</g></g>` +
    `<path d="M160 180c-30 5-42 24-49 52L97 289c-5 20 20 34 36 20l14-12v61h90v-61l14 12c16 14 41 0 36-20l-14-57c-7-28-19-47-49-52z" fill="${clothes}"/>` +
    '<path d="M160 180c-30 5-42 24-49 52L97 289c-4 14 6 25 17 26l20-62c4-32 15-58 36-73z" fill="#fff" opacity=".12"/>' +
    '<path d="M147 297c-3-23 0-40 8-54M237 297c3-23 0-40-8-54" fill="none" stroke="#000" stroke-width="3" opacity=".14" stroke-linecap="round"/>' +
    `<g ${head}><path d="M84 120h32v36c-6 14-26 14-32 0z" fill="${skin}"/><path d="M84 132c10 10 24 10 32 0v12c-10 6-24 6-32-4z" opacity=".16"/>` +
    `<ellipse cx="100" cy="94" rx="36" ry="43" fill="${skin}"/><path d="M118 57c24 14 24 62-4 77 10-22 12-52 4-77z" opacity=".08"/>` +
    `<g fill="${hair}">${HAIR_TOP[value.hair]}${BEARD[value.beard]}</g>` +
    '<g fill="none" stroke="#1b1411" stroke-width="2.6" stroke-linecap="round"><path d="M80 94q5-5 10 0M110 94q5-5 10 0"/>' +
    // com barba a boca precisa ser clara para aparecer
    `<path d="M91 ${beard ? 117 : 114}q9 ${beard ? 5 : 7} 18 0"${beard ? ' stroke="#f3e3d6"' : ''}/><path d="M100 97l-3 9h5" opacity=".45"/></g></g>` +
    '<path d="M134 249c24-6 46-1 58 12 12-13 34-18 58-12v10c-24-4-46 0-58 13-12-13-34-17-58-13z" fill="#f4e5c6"/>' +
    '<path d="M135 258c23-5 45-1 57 12 12-13 34-17 57-12l-7 50c-20-4-38-1-50 8-12-9-30-12-50-8z" fill="#5b3425"/>' +
    '<path d="M192 270v46" stroke="#000" stroke-width="3" opacity=".25"/>' +
    `${hand}<g transform="matrix(-1 0 0 1 384 0)">${hand}</g>` +
    `<path d="${legs}" fill="${pants}"/><path d="${legs}" fill="#000" opacity=".18"/>` +
    `<path d="M173 436h20l-2 26h-18z" fill="${skin}"/><path d="M148 352l66 4-18 84h-28z" fill="${pants}"/>` +
    '<path d="M160 468c0-16 10-20 23-20s24 6 24 16c0 8-8 9-23 9s-24 1-24-5z" fill="#46281b"/>' +
    `<g transform="translate(0 12)"><path d="M243 400l22-9 9 30-18 10z" fill="${skin}"/>` +
    `<path d="M124 338c10-20 40-46 62-56 18-8 32 2 40 20l42 90-28 14-36-62c-16 14-40 26-60 24-20-2-28-16-20-30z" fill="${pants}"/>` +
    '<path d="M204 344c10-10 18-22 20-36" fill="none" stroke="#000" stroke-width="3" opacity=".18" stroke-linecap="round"/>' +
    '<path d="M250 420c8-9 17-9 25-2 9 8 18 14 14 22-5 9-18 6-28-2-8-6-15-12-11-18z" fill="#46281b"/></g>';
  return { background, markup };
}

// Nomes para a tela de montagem, na mesma ordem das listas acima.
const named = (names, colors) => names.map((label, i) => (colors ? { label, color: colors[i] } : { label }));
export const avatarChoices = [
  { key: 'hair', label: 'Cabelo', options: named(['Curto de lado', 'Longo', 'Coque', 'Cacheado', 'Curto repicado']) },
  { key: 'beard', label: 'Barba', options: named(['Sem barba', 'Com barba']) },
  { key: 'skin', label: 'Tom de pele', options: named(['Tom 1', 'Tom 2', 'Tom 3', 'Tom 4', 'Tom 5', 'Tom 6'], SKIN) },
  { key: 'hair_color', label: 'Cor do cabelo', options: named(['Preto', 'Castanho escuro', 'Castanho', 'Loiro', 'Ruivo', 'Grisalho'], HAIR_COLOR) },
  { key: 'outfit', label: 'Roupa', options: named(['Verde', 'Mostarda', 'Terracota', 'Vinho', 'Azul', 'Areia'], OUTFIT) },
  { key: 'chair', label: 'Poltrona', options: named(['Oliva', 'Terracota', 'Musgo', 'Areia'], CHAIR.map(([color]) => color)) },
];
