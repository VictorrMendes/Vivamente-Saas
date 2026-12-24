/** Monta a query string de uma listagem; valores vazios (undefined, null, '', 0) ficam de fora. */
export function toQuery(params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, String(value));
  }
  return query.toString();
}
