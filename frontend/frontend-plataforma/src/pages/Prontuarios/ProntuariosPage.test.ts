import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import ProntuariosPage from './ProntuariosPage.vue';
import { mockLogin } from '@/test/mockLogin';

describe('ProntuariosPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lista pacientes e leva à aba de prontuário', async () => {
    setActivePinia(createPinia());
    mockLogin('THERAPIST');
    const fetchMock = vi.fn((_url: string) =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: [
              { id: 7, name: 'Maria Souza', total_records: 2, last_recorded_at: '2026-09-10T12:00:00Z' },
              { id: 8, name: 'João Lima', total_records: 0, last_recorded_at: null },
            ],
            pagination: { page: 1, per_page: 10, total: 2, total_pages: 1 },
          }),
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: ProntuariosPage },
        { path: '/prontuarios/:id', component: { template: '<div />' } },
      ],
    });
    router.push('/');
    await router.isReady();
    const wrapper = mount(ProntuariosPage, { global: { plugins: [router] } });
    await flushPromises();

    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/v1/clinical-records/patients');
    expect(wrapper.text()).toContain('2 registros · último em 10/09/2026');
    expect(wrapper.text()).toContain('Sem registros');
    expect(wrapper.find('a').attributes('href')).toBe('/prontuarios/7');
  });
});
