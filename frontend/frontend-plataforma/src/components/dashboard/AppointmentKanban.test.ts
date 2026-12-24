import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import AppointmentKanban from './AppointmentKanban.vue';
import type { Appointment, AppointmentStatus } from '@/types/appointment';

const appt = (id: number, day: number, status: AppointmentStatus): Appointment => ({
  id, client: id, status,
  startsAt: new Date(2026, 8, day, 10).toISOString(),
  endsAt: new Date(2026, 8, day, 11).toISOString(),
});

describe('AppointmentKanban', () => {
  it('coloca cada atendimento no dia certo, com a cor do status, e troca de semana', async () => {
    const wrapper = mount(AppointmentKanban, {
      props: {
        weekStart: new Date(2026, 8, 7),
        appointments: [appt(1, 7, 'CONFIRMED'), appt(2, 9, 'PENDING'), appt(3, 13, 'CANCELLED')],
        clientName: (id: number) => `Paciente ${id}`,
        detailOf: () => 'Online',
      },
    });
    const day = (key: string) => wrapper.find(`[data-day="${key}"]`);
    const cardClass = (key: string) => day(key).find('button').classes();

    expect(wrapper.findAll('[data-day]')).toHaveLength(7);
    expect(cardClass('2026-09-07')).toContain('border-l-success');
    expect(cardClass('2026-09-09')).toContain('border-l-warning');
    expect(cardClass('2026-09-13')).toContain('border-l-error');
    expect(day('2026-09-08').text()).toContain('Livre');

    await day('2026-09-09').find('button').trigger('click');
    expect((wrapper.emitted('select')?.[0]?.[0] as Appointment).id).toBe(2);

    await wrapper.find('[aria-label="Próxima semana"]').trigger('click');
    expect(wrapper.emitted('update:weekStart')?.[0]).toEqual([new Date(2026, 8, 14)]);
  });
});
