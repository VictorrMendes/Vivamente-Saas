import { backApi } from '@/services/api/client';
import type { PaginatedEnvelope } from '@/types/api';

/**
 * Lê todas as páginas de uma listagem. Uma única página (`per_page=100`) descarta o
 * resto em silêncio: horários futuros somem, o "Sessões realizadas" do cliente fica
 * errado, o autopreenchimento não acha o pacote. `path` pode ter query (`?client=1`).
 */
export async function fetchAllPages<T>(path: string, perPage = 100): Promise<T[]> {
  const url = new URL(path, 'http://x');
  url.searchParams.set('per_page', String(perPage));
  const all: T[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    url.searchParams.set('page', String(page));
    const res = await backApi<PaginatedEnvelope<T>>(`${url.pathname}${url.search}`);
    all.push(...res.data);
    totalPages = res.pagination.total_pages;
    page += 1;
  } while (page <= totalPages);
  return all;
}
