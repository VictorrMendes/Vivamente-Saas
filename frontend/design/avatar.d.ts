/** Número do desenho pronto escolhido pelo terapeuta (ver docs/adr/0004). */
export type Avatar = number;

/** Miolo de um SVG `0 0 384 480`, sem a tag `<svg>`. `null` quando não há desenho válido. */
export function avatarDrawing(value: unknown): { background: string; markup: string } | null;

/** Miolo da poltrona da marca, num SVG `36 196 312 276`. Só para cores fixas do código. */
export function chairMarkup(color: string, shade: string): string;

/** Caderno fechado deixado no assento da poltrona vazia. */
export const closedBookMarkup: string;

/** Os desenhos que dá para escolher: o número guardado no Back e como descrevê-lo. */
export const avatarOptions: readonly { id: Avatar; label: string }[];
