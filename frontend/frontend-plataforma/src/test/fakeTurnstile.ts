import { vi } from 'vitest';
import type { TurnstileOptions } from '@/lib/turnstile';

/** Faz de conta que o script da Cloudflare já carregou. */
export function fakeTurnstile() {
  const fake = {
    options: undefined as TurnstileOptions | undefined,
    render: vi.fn((_: HTMLElement, options: TurnstileOptions) => {
      fake.options = options;
      return 'widget-1';
    }),
    remove: vi.fn(),
    solve: (token: string) => fake.options!.callback(token),
  };
  vi.stubGlobal('turnstile', fake);
  return fake;
}
