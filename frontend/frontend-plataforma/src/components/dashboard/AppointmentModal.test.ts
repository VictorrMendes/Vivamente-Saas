import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import AppointmentModal from './AppointmentModal.vue';
import { mockLogin } from '@/test/mockLogin';
import type { AppointmentStatus } from '@/types/appointment';

let wrapper: VueWrapper;

function render(status: AppointmentStatus) {
  setActivePinia(createPinia());
  mockLogin('THERAPIST');
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)*', component: { template: '<div />' } }] });
  wrapper = mount(AppointmentModal, {
    attachTo: document.body,
    props: {
      appointment: { id: 4, client: 1, status, startsAt: '2099-01-05T12:00:00Z', endsAt: '2099-01-05T13:00:00Z' },
      clientName: 'Maria',
      detail: 'Online',
    },
    global: { plugins: [router], stubs: { RouterLink: RouterLinkStub } },
  });
  return flushPromises();
}

const button = (action: string) => document.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!;

describe('AppointmentModal', () => {
  afterEach(() => {
    wrapper.unmount();
    vi.unstubAllGlobals();
  });

  it('pendente: pode pedir confirmação e cancelar, mas não iniciar', async () => {
    await render('PENDING');
    expect(button('request').disabled).toBe(false);
    expect(button('start').disabled).toBe(true);
    expect(button('cancel').disabled).toBe(false);
  });

  it('só cancela depois do segundo clique', async () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response(JSON.stringify({ data: {} }))));
    vi.stubGlobal('fetch', fetchMock);
    await render('CONFIRMED');

    button('cancel').click();
    await flushPromises();
    expect(fetchMock).not.toHaveBeenCalled();

    button('confirm-cancel').click();
    await flushPromises();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/v1/appointments/4/cancel');
    expect(wrapper.emitted('changed')).toHaveLength(1);
    expect(wrapper.emitted('close')).toHaveLength(1);
  });
});
