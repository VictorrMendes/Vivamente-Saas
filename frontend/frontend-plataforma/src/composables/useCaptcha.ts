import { computed, ref } from 'vue';
import { captchaSiteKeyOf } from '@/services/api/oauth';

/** Captcha que o Oauth pede só em acesso estranho. Cada token vale um envio. */
export function useCaptcha() {
  const siteKey = ref<string | null>(null);
  const token = ref('');
  const round = ref(0); // muda para o widget ser redesenhado e gerar outro token
  const pending = computed(() => siteKey.value !== null && !token.value);

  async function attempt<T>(send: (captchaToken: string) => Promise<T>): Promise<T> {
    const used = token.value;
    token.value = '';
    try {
      const result = await send(used);
      siteKey.value = null;
      return result;
    } catch (error) {
      siteKey.value = captchaSiteKeyOf(error) ?? siteKey.value;
      throw error;
    } finally {
      round.value++;
    }
  }

  return { siteKey, token, round, pending, attempt };
}
