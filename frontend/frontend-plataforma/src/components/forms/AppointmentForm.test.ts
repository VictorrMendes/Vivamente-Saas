import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { mockLogin } from '@/test/mockLogin';
import AppointmentForm from './AppointmentForm.vue';
import type { Appointment } from '@/types/appointment';
import type { Client } from '@/types/client';
import type { Package } from '@/types/package';
import type { Professional } from '@/types/professional';

const clients: Client[] = [
  { id: 1, name: 'Maria Souza', email: 'maria@x.com', phone: '119', createdAt: 'x' },
  { id: 2, name: 'Carlos Lima', email: 'carlos@x.com', phone: '119', createdAt: 'x' },
];
const packages: Package[] = [
  { id: 10, client: 1, name: 'Pacote da Maria', totalSessions: 4, totalValue: 100, status: 'ACTIVE', startDate: '2026-01-01', usedSessions: 0, remainingSessions: 4 },
  { id: 20, client: 2, name: 'Pacote do Carlos', totalSessions: 4, totalValue: 100, status: 'ACTIVE', startDate: '2026-01-01', usedSessions: 0, remainingSessions: 4 },
];
const professionals: Professional[] = [
  { id: 1, user: 1, slug: 'ana', fullName: 'Ana Paula', bio: '', isPublic: true, specialtyIds: [] },
];

function mountForm(overrides: Record<string, unknown> = {}) {
  return mount(AppointmentForm, {
    props: { clients, services: [], packages, role: 'THERAPIST', saving: false, ...overrides },
  });
}

describe('AppointmentForm — acessibilidade, validação e pacote por cliente', () => {
  it('cada campo tem label associado por id (a11y)', () => {
    const wrapper = mountForm();
    for (const label of wrapper.findAll('label')) {
      const forAttr = label.attributes('for');
      expect(forAttr, `label "${label.text()}" sem for=`).toBeTruthy();
      expect(wrapper.find(`#${forAttr}`).exists(), `nenhum campo com id="${forAttr}"`).toBe(true);
    }
  });

  it('limpa o pacote selecionado ao trocar de cliente e só oferece pacotes elegíveis', async () => {
    const wrapper = mountForm();
    const [clientSelect, , packageSelect] = wrapper.findAll('select');

    await clientSelect!.setValue('1');
    await packageSelect!.setValue('10');
    expect((packageSelect!.element as HTMLSelectElement).value).toBe('10');

    // troca pro cliente 2 — o pacote 10 (da Maria) não é mais elegível, deve ser limpo.
    await clientSelect!.setValue('2');
    // o pacote da Maria sai; o único elegível do Carlos é escolhido no lugar
    expect((packageSelect!.element as HTMLSelectElement).value).toBe('20');
    const options = packageSelect!.findAll('option').map((o) => o.element.value);
    expect(options).not.toContain('10');
    expect(options).toContain('20');
  });

  it('não emite submit e mostra erro quando nenhum cliente é selecionado', async () => {
    const wrapper = mountForm();
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('submit')).toBeUndefined();
    expect(wrapper.text()).toContain('Selecione um cliente.');
  });

  it('rejeita horário final antes ou igual ao inicial', async () => {
    const wrapper = mountForm();
    const [clientSelect] = wrapper.findAll('select');
    await clientSelect!.setValue('1');
    const [dateInput, startInput, endInput] = wrapper.findAll('input[type=date], input[type=time]');
    await dateInput!.setValue('2026-10-10');
    await startInput!.setValue('10:00');
    await endInput!.setValue('09:00');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('submit')).toBeUndefined();
    expect(wrapper.text()).toContain('O horário final precisa ser depois do inicial.');
  });

  it('ADMIN criando consulta precisa informar o profissional (exigido pelo Back)', async () => {
    const wrapper = mountForm({ role: 'ADMIN', professionals });
    const [clientSelect] = wrapper.findAll('select');
    await clientSelect!.setValue('1');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('submit')).toBeUndefined();
    expect(wrapper.text()).toContain('Selecione o profissional.');

    const selects = wrapper.findAll('select');
    const profSelect = selects.find((s) => s.findAll('option').some((o) => o.text() === 'Ana Paula'));
    await profSelect!.setValue('1');
    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('submit');
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toMatchObject({ professional: 1 });
  });

  it('THERAPIST não vê nem envia o campo profissional (o Back resolve sozinho)', async () => {
    const wrapper = mountForm({ role: 'THERAPIST' });
    expect(wrapper.text()).not.toContain('Profissional');
    const [clientSelect] = wrapper.findAll('select');
    await clientSelect!.setValue('1');
    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('submit');
    expect(emitted![0]![0]).not.toHaveProperty('professional');
  });

  it('envia preço zero e observações/link limpos de verdade, sem mascarar como undefined', async () => {
    const initial: Appointment = {
      id: 5,
      client: 1,
      startsAt: '2026-10-10T13:00:00.000Z',
      endsAt: '2026-10-10T14:00:00.000Z',
      status: 'PENDING',
      modality: 'ONLINE',
      callLink: 'https://old.example.com',
      price: 150,
      notes: 'Nota antiga',
    };
    const wrapper = mountForm({ initial });
    const priceInput = wrapper.find('input[type=number]');
    await priceInput.setValue('0');
    const callLinkInput = wrapper.find('input[type=url]');
    await callLinkInput.setValue('');
    const notesTextarea = wrapper.find('textarea');
    await notesTextarea.setValue('');

    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('submit')![0]![0] as Record<string, unknown>;
    expect(emitted.price).toBe(0);
    expect(emitted.callLink).toBe('');
    expect(emitted.notes).toBe('');
  });

  it('edição sem trocar o pacote não reenvia a chave `package` (evita revalidar contra pacote já esgotado)', async () => {
    const initial: Appointment = {
      id: 6,
      client: 1,
      package: 10,
      startsAt: '2026-10-10T13:00:00.000Z',
      endsAt: '2026-10-10T14:00:00.000Z',
      status: 'PENDING',
      modality: 'IN_PERSON',
      price: 150,
    };
    const wrapper = mountForm({ initial });
    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('submit')![0]![0] as Record<string, unknown>;
    expect(emitted).not.toHaveProperty('package');
  });

  it('edição que troca o pacote reenvia a chave `package` com o novo valor', async () => {
    const initial: Appointment = {
      id: 7,
      client: 1,
      package: 10,
      startsAt: '2026-10-10T13:00:00.000Z',
      endsAt: '2026-10-10T14:00:00.000Z',
      status: 'PENDING',
      modality: 'IN_PERSON',
      price: 150,
    };
    const wrapper = mountForm({ initial });
    const selects = wrapper.findAll('select');
    const packageSelect = selects[selects.length - 2]!; // client, service, package, modality
    await packageSelect.setValue('');
    await wrapper.find('form').trigger('submit.prevent');
    const emitted = wrapper.emitted('submit')![0]![0] as Record<string, unknown>;
    expect(emitted.package).toBeNull();
  });
});

describe('AppointmentForm — preenchimento pelo plano do cliente e recorrência', () => {
  const services = [
    { id: 7, name: 'Terapia individual', durationMinutes: 50, price: 200, modality: 'ONLINE' as const },
    { id: 8, name: 'Avaliação', durationMinutes: 60, price: 300, modality: 'ONLINE' as const },
  ];
  const plan: Package[] = [
    { id: 10, client: 1, service: 7, name: 'Plano 4 sessões', totalSessions: 4, totalValue: 600, status: 'ACTIVE', startDate: '2026-01-01', usedSessions: 0, remainingSessions: 4 },
    { id: 11, client: 2, service: 8, name: 'Vencido', totalSessions: 4, totalValue: 400, status: 'COMPLETED', startDate: '2026-01-01', usedSessions: 4, remainingSessions: 0 },
  ];
  const field = (wrapper: ReturnType<typeof mountForm>, label: string) =>
    wrapper.findAll('label').find((l) => l.text().startsWith(label))!;
  const control = (wrapper: ReturnType<typeof mountForm>, label: string) =>
    wrapper.find(`#${field(wrapper, label).attributes('for')}`);

  it('escolher o cliente preenche pacote, serviço e valor por sessão', async () => {
    const wrapper = mountForm({ services, packages: plan });
    await control(wrapper, 'Cliente').setValue('1');

    expect((control(wrapper, 'Pacote').element as HTMLSelectElement).value).toBe('10');
    expect((control(wrapper, 'Serviço').element as HTMLSelectElement).value).toBe('7');
    expect((control(wrapper, 'Valor').element as HTMLInputElement).value).toBe('150');
    expect(wrapper.text()).toContain('Plano 4 sessões');
  });

  it('cliente sem pacote utilizável limpa serviço e valor; escolher serviço puxa o preço dele', async () => {
    const wrapper = mountForm({ services, packages: plan });
    await control(wrapper, 'Cliente').setValue('1');
    await control(wrapper, 'Cliente').setValue('2'); // plano do 2 está concluído

    expect((control(wrapper, 'Pacote').element as HTMLSelectElement).value).toBe('');
    expect((control(wrapper, 'Serviço').element as HTMLSelectElement).value).toBe('');
    expect((control(wrapper, 'Valor').element as HTMLInputElement).value).toBe('0');

    await control(wrapper, 'Serviço').setValue('8');
    expect((control(wrapper, 'Valor').element as HTMLInputElement).value).toBe('300');
  });

  it('edição não é sobrescrita pelo plano do cliente', () => {
    const initial: Appointment = { id: 1, client: 1, startsAt: '2027-01-01T13:00:00Z', endsAt: '2027-01-01T13:50:00Z', status: 'PENDING', price: 99 };
    const wrapper = mountForm({ services, packages: plan, initial });
    expect((control(wrapper, 'Valor').element as HTMLInputElement).value).toBe('99');
    expect(wrapper.text()).not.toContain('Repetir');
  });

  it('recorrência emite recurrence + occurrences, limitada às sessões do pacote', async () => {
    const wrapper = mountForm({ services, packages: plan });
    await control(wrapper, 'Cliente').setValue('1');
    await control(wrapper, 'Repetir').setValue('BIWEEKLY');
    await control(wrapper, 'Total de consultas').setValue('9'); // pacote só tem 4
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('submit')).toBeUndefined();
    expect(wrapper.text()).toContain('entre 2 e 4');

    await control(wrapper, 'Total de consultas').setValue('3');
    await wrapper.find('form').trigger('submit.prevent');
    const payload = wrapper.emitted('submit')![0]![0] as Record<string, unknown>;
    expect(payload).toMatchObject({ client: 1, service: 7, package: 10, price: 150, recurrence: 'BIWEEKLY', occurrences: 3 });
  });

  it('pacote com 1 sessão restante: repetição desabilitada com explicação (sem "entre 2 e 1")', async () => {
    const last: Package[] = [{ ...plan[0]!, remainingSessions: 1 }, plan[1]!];
    const wrapper = mountForm({ services, packages: last });
    await control(wrapper, 'Cliente').setValue('1');
    expect((control(wrapper, 'Repetir').element as HTMLSelectElement).disabled).toBe(true);
    expect(wrapper.text()).toContain('só 1 sessão restante');
    await wrapper.find('form').trigger('submit.prevent');
    expect(wrapper.emitted('submit')![0]![0]).not.toHaveProperty('recurrence');
  });

  it('com poucas sessões restantes o total de consultas acompanha o saldo', async () => {
    const three: Package[] = [{ ...plan[0]!, remainingSessions: 3 }, plan[1]!];
    const wrapper = mountForm({ services, packages: three });
    await control(wrapper, 'Repetir').setValue('WEEKLY'); // 4 é o padrão, mas ainda sem pacote (máx. 52)
    await control(wrapper, 'Cliente').setValue('1'); // escolhe o pacote de 3 sessões
    expect((control(wrapper, 'Total de consultas').element as HTMLInputElement).value).toBe('3');
  });

  it('serviço e valor digitados à mão não são apagados ao escolher um cliente sem pacote', async () => {
    const wrapper = mountForm({ services, packages: plan });
    await control(wrapper, 'Serviço').setValue('8');
    await control(wrapper, 'Valor').setValue('333');
    await control(wrapper, 'Cliente').setValue('2'); // plano do cliente 2 está concluído: sem pacote utilizável
    expect((control(wrapper, 'Serviço').element as HTMLSelectElement).value).toBe('8');
    expect((control(wrapper, 'Valor').element as HTMLInputElement).value).toBe('333');
  });

  it('pacotes que chegam depois (sem pacote utilizável para o cliente) não apagam serviço e valor digitados', async () => {
    const wrapper = mountForm({ services, packages: [] });
    await control(wrapper, 'Cliente').setValue('2');
    await control(wrapper, 'Serviço').setValue('8');
    await control(wrapper, 'Valor').setValue('333');
    await wrapper.setProps({ packages: plan }); // resposta lenta de /packages
    expect((control(wrapper, 'Serviço').element as HTMLSelectElement).value).toBe('8');
    expect((control(wrapper, 'Valor').element as HTMLInputElement).value).toBe('333');
  });
});

describe('AppointmentForm — completa os dados pela última sessão do cliente', () => {
  afterEach(() => vi.unstubAllGlobals());
  const value = (wrapper: ReturnType<typeof mountForm>, selector: string) => (wrapper.find(selector).element as HTMLInputElement).value;

  it('preenche valor, link e fim, mostra o contato e não vaza para o cliente seguinte', async () => {
    setActivePinia(createPinia());
    mockLogin('THERAPIST');
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify({
      data: url.includes('client=1')
        ? [{ id: 9, client: 1, startsAt: '2026-09-01T13:00:00Z', endsAt: '2026-09-01T13:50:00Z', status: 'COMPLETED', modality: 'ONLINE', callLink: 'https://call.example.com/maria', price: '180.00' }]
        : [],
      pagination: { page: 1, per_page: 10, total: 1, total_pages: 1 },
    })))));
    const wrapper = mountForm({ packages: [] });
    const clientSelect = wrapper.find('select');

    await clientSelect.setValue('1');
    await flushPromises();
    expect(value(wrapper, 'input[type=number]')).toBe('180');
    expect(value(wrapper, 'input[type=url]')).toBe('https://call.example.com/maria');
    expect(wrapper.findAll('input[type=time]').map((i) => (i.element as HTMLInputElement).value)).toEqual(['09:00', '09:50']);
    expect(wrapper.text()).toContain('maria@x.com');

    await clientSelect.setValue('2');
    await flushPromises();
    expect(value(wrapper, 'input[type=number]')).toBe('0');
    expect(value(wrapper, 'input[type=url]')).toBe('');
  });

  it('valor digitado antes de escolher o cliente não é trocado pelo da última sessão', async () => {
    setActivePinia(createPinia());
    mockLogin('THERAPIST');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({
      data: [{ id: 9, client: 1, startsAt: '2026-09-01T13:00:00Z', endsAt: '2026-09-01T13:50:00Z', status: 'COMPLETED', price: '180.00' }],
      pagination: { page: 1, per_page: 10, total: 1, total_pages: 1 },
    })))));
    const wrapper = mountForm({ packages: [] });
    await wrapper.find('input[type=number]').setValue('333');
    await wrapper.find('select').setValue('1');
    await flushPromises();
    expect(value(wrapper, 'input[type=number]')).toBe('333');
  });

  it('voltar o pacote para "Nenhum" some com o aviso e devolve o valor da última sessão', async () => {
    setActivePinia(createPinia());
    mockLogin('THERAPIST');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({
      data: [{ id: 9, client: 1, startsAt: '2026-09-01T13:00:00Z', endsAt: '2026-09-01T13:50:00Z', status: 'COMPLETED', price: '180.00' }],
      pagination: { page: 1, per_page: 10, total: 1, total_pages: 1 },
    })))));
    const wrapper = mountForm({ packages: [], plans: [{ id: 3, name: 'Quinzenal', totalSessions: 4, totalValue: 320 }] });
    const [client, , pkg] = wrapper.findAll('select');
    await client!.setValue('1');
    await flushPromises();

    await pkg!.setValue('-3');
    expect(value(wrapper, 'input[type=number]')).toBe('80');
    expect(wrapper.text()).toContain('preenchidos pelo pacote');

    await pkg!.setValue('');
    await flushPromises();
    expect(value(wrapper, 'input[type=number]')).toBe('180');
    expect(wrapper.text()).not.toContain('preenchidos pelo pacote');
  });
});

describe('AppointmentForm — troca de cliente com pacote igual ao histórico', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('o serviço e o valor do pacote do novo cliente não são apagados junto com o histórico do anterior', async () => {
    setActivePinia(createPinia());
    mockLogin('THERAPIST');
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify({
      data: url.includes('client=1')
        ? [{ id: 9, client: 1, service: 7, startsAt: '2026-09-01T13:00:00Z', endsAt: '2026-09-01T13:50:00Z', status: 'COMPLETED', price: '150.00' }]
        : [],
      pagination: { page: 1, per_page: 10, total: 1, total_pages: 1 },
    })))));
    const services = [{ id: 7, name: 'Terapia individual', durationMinutes: 50, price: 200, modality: 'ONLINE' as const }];
    const onlySecond: Package[] = [{ id: 20, client: 2, service: 7, name: 'Plano 4', totalSessions: 4, totalValue: 600, status: 'ACTIVE', startDate: '2026-01-01', usedSessions: 0, remainingSessions: 4 }];
    const wrapper = mountForm({ services, packages: onlySecond });
    const [client, service, pkg] = wrapper.findAll('select');

    await client!.setValue('1');
    await flushPromises();
    await client!.setValue('2');
    await flushPromises();

    expect((pkg!.element as HTMLSelectElement).value).toBe('20');
    expect((service!.element as HTMLSelectElement).value).toBe('7');
    expect((wrapper.find('input[type=number]').element as HTMLInputElement).value).toBe('150');
  });
});

describe('AppointmentForm — pacote do catálogo no seletor', () => {
  const plans = [{ id: 3, name: 'Quinzenal', totalSessions: 4, totalValue: 800 }];

  it('lista o modelo, preenche o valor por sessão e envia o id do modelo para atribuir ao salvar', async () => {
    const wrapper = mountForm({ packages: [], plans });
    const [client, , pkg] = wrapper.findAll('select');
    await client!.setValue('1');
    await pkg!.setValue('-3');
    expect((wrapper.find('input[type=number]').element as HTMLInputElement).value).toBe('200');

    await wrapper.find('form').trigger('submit.prevent');
    const [payload, planId] = wrapper.emitted('submit')![0]! as [Record<string, unknown>, number];
    expect(planId).toBe(3);
    expect(payload.package).toBeNull();

    // Depois de atribuído, o seletor passa a usar o pacote do cliente (um novo envio não duplica).
    await wrapper.setProps({
      packages: [{ id: 30, client: 1, plan: 3, name: 'Quinzenal', totalSessions: 4, totalValue: 800, status: 'ACTIVE', startDate: '2026-01-01', usedSessions: 0, remainingSessions: 4 }],
    });
    expect((pkg!.element as HTMLSelectElement).value).toBe('30');
    expect(pkg!.findAll('option').map((o) => o.element.value)).toEqual(['', '30']);
  });
});

describe('AppointmentForm — depois do início do atendimento', () => {
  const started = (status: 'IN_PROGRESS' | 'COMPLETED'): Appointment => ({
    id: 3, client: 1, startsAt: '2027-01-01T13:00:00Z', endsAt: '2027-01-01T13:50:00Z', status, price: 150, notes: 'Antes',
  });
  const disabledIds = (wrapper: ReturnType<typeof mountForm>) =>
    wrapper.findAll('select, input').filter((el) => (el.element as HTMLInputElement).disabled).map((el) => el.attributes('type') ?? el.element.tagName.toLowerCase());

  it.each(['IN_PROGRESS', 'COMPLETED'] as const)('%s: horário, cliente, serviço e pacote travados; valor e observações editáveis', async (status) => {
    const wrapper = mountForm({ initial: started(status) });
    expect(wrapper.text()).toContain('O atendimento já começou');
    const locked = disabledIds(wrapper);
    expect(locked.filter((t) => t === 'select')).toHaveLength(4); // cliente, serviço, pacote, modalidade
    expect(locked).toEqual(expect.arrayContaining(['date', 'time']));
    const price = wrapper.find('input[type="number"]');
    expect((price.element as HTMLInputElement).disabled).toBe(false);
    expect((wrapper.find('textarea').element as HTMLTextAreaElement).disabled).toBe(false);
  });

  it('consulta pendente continua totalmente editável e sem o aviso', () => {
    const wrapper = mountForm({ initial: { ...started('IN_PROGRESS'), status: 'PENDING' } });
    expect(wrapper.text()).not.toContain('O atendimento já começou');
    expect(disabledIds(wrapper)).toEqual([]);
  });
});
