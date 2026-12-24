import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import ConfirmDialog from './ConfirmDialog.vue';

// O uso padrão do app: o pai guarda o "alvo" (id a excluir/cancelar) e o zera ao fechar o diálogo.
// O handler de confirmação lê esse alvo, então "confirm" precisa chegar ANTES do fechamento.
const Host = defineComponent({
  components: { ConfirmDialog },
  setup() {
    const target = ref<number | null>(5);
    const seenOnConfirm = ref<number | null | 'never'>('never');
    return { target, seenOnConfirm };
  },
  template: `<ConfirmDialog :open="target !== null" title="Excluir" description="d"
    @update:open="(v) => { if (!v) target = null }" @confirm="seenOnConfirm = target" />`,
});

const clickButton = (label: string) => {
  const button = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;
  button.click();
};

describe('ConfirmDialog', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('confirmar entrega o alvo ao handler antes de o pai zerá-lo ao fechar', async () => {
    const wrapper = mount(Host, { attachTo: document.body });
    await flushPromises();
    clickButton('Excluir');
    await flushPromises();
    expect(wrapper.vm.seenOnConfirm).toBe(5);
    expect(wrapper.vm.target).toBeNull(); // e o diálogo fecha
  });

  it('cancelar fecha sem confirmar', async () => {
    const wrapper = mount(Host, { attachTo: document.body });
    await flushPromises();
    clickButton('Cancelar');
    await flushPromises();
    expect(wrapper.vm.seenOnConfirm).toBe('never');
    expect(wrapper.vm.target).toBeNull();
  });
});
