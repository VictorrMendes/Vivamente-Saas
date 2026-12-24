/** As seis escolhas do terapeuta, cada uma a posição numa lista (ver docs/adr/0004). */
export interface Avatar {
  hair: number;
  beard: number;
  skin: number;
  hair_color: number;
  outfit: number;
  chair: number;
}

/** Miolo de um SVG `0 0 384 480`, sem a tag `<svg>`. `null` quando não há desenho válido. */
export function avatarDrawing(value: unknown): { background: string; markup: string } | null;

/** Miolo da poltrona da marca, num SVG `36 196 312 276`. Só para cores fixas do código. */
export function chairMarkup(color: string, shade: string): string;

/** Caderno fechado deixado no assento da poltrona vazia. */
export const closedBookMarkup: string;

/** As escolhas com nome (e cor, quando houver), na ordem que o Back guarda. */
export const avatarChoices: readonly {
  key: keyof Avatar;
  label: string;
  options: readonly { label: string; color?: string }[];
}[];
