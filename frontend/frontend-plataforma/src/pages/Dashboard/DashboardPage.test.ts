import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import DashboardPage from './DashboardPage.vue';
import AppointmentKanban from '@/components/dashboard/AppointmentKanban.vue';
import AppointmentModal from '@/components/dashboard/AppointmentModal.vue';
import { mockLogin } from '@/test/mockLogin';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const page = (data: unknown[]) => ({ data, pagination: { page: 1, per_page: 100, total: data.length, total_pages: 1 } });
const metrics = {
  data: { new_leads: 0, active_clients: 0, sessions_this_month: 0, appointments_today: 0, upcoming_appointments: [],
    pending_payments: { count: 0, total: '0.00' }, monthly_summary: { received_total: '0.00', sessions_count: 0 }, recent_activity: [] },
};
const appointment = { id: 7, client: 42, startsAt: new Date().toISOString(), endsAt: new Date().toISOString(), status: 'PENDING' as const };

async function render(respond: (url: string) => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(respond));
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)*', component: { template: '<div/>' } }] });
  router.push('/dashboard');
  await router.isReady();
  const wrapper = mount(DashboardPage, { global: { plugins: [router] } });
  await flushPromises();
  return wrapper;
}

describe('DashboardPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockLogin('THERAPIST');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  const ok = (url: string) => Promise.resolve(json(url.includes('/dashboard') ? metrics : page([])));

  it('só chama um dia de "Livre" depois que os atendimentos chegam', async () => {
    const wrapper = await render(ok);
    expect(wrapper.findComponent(AppointmentKanban).text()).toContain('Livre');
  });

  it('não mostra "Livre" quando a busca dos atendimentos falha', async () => {
    const wrapper = await render((url) => (url.includes('/appointments') ? Promise.resolve(json({ detail: 'x' }, 500)) : ok(url)));
    expect(wrapper.text()).toContain('Não foi possível carregar os atendimentos.');
    expect(wrapper.findComponent(AppointmentKanban).text()).not.toContain('Livre');
  });

  it('não mostra "Livre" enquanto a busca não termina', async () => {
    const wrapper = await render((url) => (url.includes('/appointments') ? new Promise<Response>(() => {}) : ok(url)));
    expect(wrapper.findComponent(AppointmentKanban).text()).not.toContain('Livre');
  });

  it('o modal continua aberto quando a recarga das métricas demora', async () => {
    let metricsCalls = 0;
    const wrapper = await render((url) => (url.includes('/dashboard') && ++metricsCalls > 1 ? new Promise<Response>(() => {}) : ok(url)));
    wrapper.findComponent(AppointmentKanban).vm.$emit('select', appointment);
    await flushPromises();
    expect(wrapper.findComponent(AppointmentModal).exists()).toBe(true);

    vi.useFakeTimers();
    wrapper.findComponent(AppointmentModal).vm.$emit('changed');
    await vi.advanceTimersByTimeAsync(400);
    expect(wrapper.findComponent(AppointmentModal).exists()).toBe(true);
  });
});
