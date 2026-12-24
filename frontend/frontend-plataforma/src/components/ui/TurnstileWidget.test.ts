import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import TurnstileWidget from './TurnstileWidget.vue';
import { fakeTurnstile } from '@/test/fakeTurnstile';

enableAutoUnmount(afterEach);

const script = () => document.head.querySelector<HTMLScriptElement>('script[src*="turnstile"]');

describe('TurnstileWidget', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    script()?.remove();
  });

  it('avisa quando o script da Cloudflare não carrega', async () => {
    const wrapper = mount(TurnstileWidget, { props: { siteKey: 'chave' } });

    script()!.dispatchEvent(new Event('error'));
    await flushPromises();

    expect(wrapper.find('[role="alert"]').text()).toContain('Não foi possível carregar a verificação');
  });

  it('carrega o script uma vez, entrega o token e o apaga quando expira', async () => {
    const wrapper = mount(TurnstileWidget, { props: { siteKey: 'chave' } });
    const turnstile = fakeTurnstile();

    script()!.dispatchEvent(new Event('load'));
    await flushPromises();
    turnstile.solve('token-1');
    turnstile.options!['expired-callback']!();

    expect(turnstile.options!.sitekey).toBe('chave');
    expect(wrapper.emitted('token')).toEqual([['token-1'], ['']]);

    turnstile.options!['error-callback']!();
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    wrapper.unmount();
    expect(turnstile.remove).toHaveBeenCalledWith('widget-1');
  });
});
