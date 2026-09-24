import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { fetchAllPages } from './fetchAllPages';

const json = (body: unknown) => new Response(JSON.stringify(body));
const page = (data: unknown[], n: number, total: number) => json({ data, pagination: { page: n, per_page: 2, total: 5, total_pages: total } });

describe('fetchAllPages', () => {
  beforeEach(() => setActivePinia(createPinia()));
  afterEach(() => vi.unstubAllGlobals());

  it('junta todas as páginas, mantém a query original e pede o per_page certo', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(page([1, 2], 1, 3))
      .mockResolvedValueOnce(page([3, 4], 2, 3))
      .mockResolvedValueOnce(page([5], 3, 3));
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchAllPages<number>('/api/v1/appointments?client=7', 2)).toEqual([1, 2, 3, 4, 5]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const urls = fetchMock.mock.calls.map((c) => c[0] as string);
    expect(urls[0]).toContain('client=7');
    expect(urls[0]).toContain('per_page=2');
    expect(urls[2]).toContain('page=3');
  });

  it('propaga o erro em vez de devolver uma lista parcial', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(page([1, 2], 1, 2))
      .mockResolvedValueOnce(new Response('{}', { status: 500 })));
    await expect(fetchAllPages('/api/v1/availability', 2)).rejects.toBeDefined();
  });
});
