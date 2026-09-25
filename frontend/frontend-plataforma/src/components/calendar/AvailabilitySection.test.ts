import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import AvailabilitySection from './AvailabilitySection.vue';
import { useAuthStore } from '@/stores/auth';

const json = (body: unknown) => new Response(JSON.stringify(body));

describe('AvailabilitySection — formulário de horário', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('data apagada: avisa em vez de lançar RangeError, e não chama o Back', async () => {
    setActivePinia(createPinia());
    useAuthStore().mockLogin('THERAPIST');
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(json({ data: [], pagination: { page: 1, per_page: 100, total: 0, total_pages: 1 } })));
    vi.stubGlobal('fetch', fetchMock);
    const w = mount(AvailabilitySection);
    await flushPromises();

    await w.find('#slot-date').setValue('');
    await w.find('form').trigger('submit');
    await flushPromises();

    expect(w.text()).toContain('Informe a data e os horários de início e fim.');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });
});
