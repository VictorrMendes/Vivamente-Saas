<script setup lang="ts">
import { LIMITS } from '@/lib/fieldLimits';
import { onMounted, reactive, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { ApiError } from '@/services/api/errors';
import { safeLoginRedirect } from '@/router/redirect';
import Button from '@/components/ui/Button.vue';
import LoginCodeModal from './LoginCodeModal.vue';
import TurnstileWidget from '@/components/ui/TurnstileWidget.vue';
import { useCaptcha } from '@/composables/useCaptcha';
import { captchaSiteKeyOf } from '@/services/api/oauth';
import type { UserRole } from '@/types/auth';
import { inputClass, labelClass } from '@/constants/formClasses';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const form = reactive({ email: '', password: '' });
const loading = ref(false);
const error = ref<string | null>(null);
const {
  siteKey: captchaSiteKey, token: captchaToken, round: captchaRound, pending: captchaPending, attempt,
} = useCaptcha();

// Segunda etapa: existe desafio = o modal do código está aberto.
const challengeId = ref<string | null>(null);
const codeBusy = ref(false);
const codeError = ref<string | null>(null);
const codeNotice = ref<string | null>(null);

// Import dinâmico atrás de `if (import.meta.env.DEV)` — o Vite elimina o
// módulo inteiro (e as senhas de teste) do bundle de produção. Carregado uma
// vez no mount (não no submit) pra não atrasar o login normal esperando essa
// promise: se ainda não resolveu quando o usuário envia o form, o atalho
// simplesmente não se aplica e cai direto no login de verdade.
const devAccounts = ref<Record<string, { password: string; role: UserRole }> | null>(null);
const devHint = ref<string[] | null>(null);
onMounted(() => {
  if (import.meta.env.DEV) {
    import('@/dev/devAccounts').then(({ DEV_ACCOUNTS }) => {
      devAccounts.value = DEV_ACCOUNTS;
      devHint.value = Object.entries(DEV_ACCOUNTS).map(
        ([email, { password, role }]) => `${email} / ${password} — ${role}`,
      );
    });
  }
});

function goToRedirect() {
  return router.replace(safeLoginRedirect(route.query.redirect));
}

function messageFor(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Não foi possível entrar. Tente novamente.';
}

async function handleSubmit() {
  if (loading.value || captchaPending.value) return;
  error.value = null;
  loading.value = true;
  try {
    const devAccount = devAccounts.value?.[form.email];
    if (devAccount && devAccount.password === form.password) {
      // loginWithDevBackdoor (não mockLogin) - autentica de verdade contra o
      // Back real via backdoor de dev, pra funcionar com dados reais sem
      // precisar do Firebase. mockLogin fica reservado pros testes.
      await auth.loginWithDevBackdoor(devAccount.role);
      await goToRedirect();
      return;
    }
    const challenge = await attempt((captcha) => auth.login(form.email, form.password, captcha));
    codeError.value = null;
    codeNotice.value = null;
    challengeId.value = challenge.challengeId;
  } catch (err) {
    error.value = messageFor(err);
  } finally {
    loading.value = false;
  }
}

async function runCodeStep(step: () => Promise<void>) {
  if (codeBusy.value) return;
  codeBusy.value = true;
  codeError.value = null;
  codeNotice.value = null;
  try {
    await step();
  } catch (err) {
    codeError.value = messageFor(err);
  } finally {
    codeBusy.value = false;
  }
}

function confirmCode(code: string) {
  return runCodeStep(async () => {
    if (!challengeId.value) return;
    await auth.verifyLoginCode(challengeId.value, code);
    challengeId.value = null;
    await goToRedirect();
  });
}

function resendCode() {
  return runCodeStep(async () => {
    try {
      const challenge = await attempt((captcha) => auth.login(form.email, form.password, captcha));
      challengeId.value = challenge.challengeId;
      codeNotice.value = 'Enviamos um novo código.';
    } catch (err) {
      if (!captchaSiteKeyOf(err)) throw err;
      // O widget fica no formulário, fora do modal: fecha o modal e pede lá.
      cancelCode();
      error.value = messageFor(err);
    }
  });
}

function cancelCode() {
  challengeId.value = null;
  // Se o código ainda está sendo conferido, a resposta que chegar depois não abre sessão.
  auth.clearSession();
}
</script>

<template>
  <div class="login-light flex min-h-screen bg-surface">
    <div class="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-primary-900 px-12 py-12 lg:flex">
      <div class="absolute -left-20 -top-20 h-72 w-72 rounded-pill bg-primary-700 blur-3xl" aria-hidden="true" />
      <div class="absolute bottom-16 right-0 h-56 w-56 translate-x-1/3 rounded-pill bg-secondary-600 blur-3xl" aria-hidden="true" />

      <div class="relative z-10">
        <p class="text-label uppercase tracking-label text-primary-300">Gestão de terapia</p>
        <p class="mt-1 font-display text-h6 tracking-tight text-text-inverse">VivaMente</p>
      </div>

      <blockquote class="relative z-10 font-display text-h3 italic leading-snug text-text-inverse">
        “Presença, cuidado e organização para a sua prática clínica.”
      </blockquote>
    </div>

    <div class="flex flex-1 flex-col items-center justify-center bg-background px-4 py-12 sm:px-8">
      <div class="mb-8 text-center lg:hidden">
        <p class="text-label uppercase tracking-label text-text-muted">Gestão de terapia</p>
        <p class="mt-1 font-display text-h6 text-primary-700">VivaMente</p>
      </div>

      <div class="w-full max-w-sm rounded-lg border border-border bg-surface p-8 shadow-sm">
      <p class="text-label uppercase tracking-label text-primary-600">Bem-vindo de volta</p>
      <h1 class="mt-1 mb-1 font-display text-h4 text-text">Entrar na Plataforma</h1>
      <p class="mb-6 text-body-sm text-text-muted">Entre com sua conta VivaMente.</p>

      <form class="space-y-4" :aria-busy="loading" @submit.prevent="handleSubmit">
        <div>
          <label for="email" :class="labelClass">E-mail</label>
          <input
            :maxlength="LIMITS.email"
            id="email"
            v-model="form.email"
            type="email"
            autocomplete="username"
            required
            :aria-describedby="error ? 'login-error' : undefined"
            :class="inputClass"
          />
        </div>
        <div>
          <label for="password" :class="labelClass">Senha</label>
          <input
            :maxlength="LIMITS.password"
            id="password"
            v-model="form.password"
            type="password"
            autocomplete="current-password"
            required
            :aria-describedby="error ? 'login-error' : undefined"
            :class="inputClass"
          />
        </div>

        <p v-if="error" id="login-error" role="alert" class="rounded-md bg-error-bg px-3 py-2 text-body-sm text-error">
          {{ error }}
        </p>

        <TurnstileWidget
          v-if="captchaSiteKey"
          :key="captchaRound"
          :site-key="captchaSiteKey"
          @token="captchaToken = $event"
        />

        <Button type="submit" :loading="loading" :disabled="captchaPending" class="w-full">
          {{ loading ? 'Entrando…' : 'Entrar' }}
        </Button>
      </form>

      <RouterLink to="/esqueci-senha" class="mt-4 inline-block text-body-sm text-text-muted underline">Esqueci minha senha</RouterLink>

      <div v-if="devHint" class="mt-6 rounded-md bg-surface-sunken p-3 text-caption text-text-muted">
        <p class="mb-1 font-medium text-text">Contas de teste (dev, sem backend):</p>
        <p v-for="line in devHint" :key="line">{{ line }}</p>
      </div>
      </div>
    </div>

    <LoginCodeModal
      :open="challengeId !== null"
      :email="form.email"
      :busy="codeBusy"
      :error="codeError"
      :notice="codeNotice"
      @confirm="confirmCode"
      @resend="resendCode"
      @cancel="cancelCode"
    />
  </div>
</template>

<style scoped>
/*
 * A página de login tem identidade fixa (painel escuro de marca + painel
 * claro de formulário) que não deve trocar com o tema do sistema — em dark
 * mode, --color-primary-700/--color-secondary-600 viram tons claros e
 * --color-background/--color-surface escurecem, colapsando o contraste entre
 * os dois painéis e deixando os inputs ilegíveis. Fixamos aqui os mesmos
 * tokens no valor de tema claro (copiados de tokens.css) pra esta página
 * sempre renderizar como desenhada, sem inventar cor fora dos tokens. É global
 * porque o modal do código, desenhado no <body>, usa a mesma classe.
 */
:global(.login-light) {
  --color-primary-300: #74a599;
  --color-primary-600: #1f5548;
  --color-primary-700: #17423a;
  --color-secondary-600: #a16f2a;
  --color-background: #f1f3f1;
  --color-surface: #ffffff;
  --color-surface-sunken: #e9ece9;
  --color-border: #dce1dd;
  --color-text: #16211d;
  --color-text-muted: #5b6b63;
  --color-text-inverse: #f3f6f4;
  --color-error: #b23a3a;
  --color-error-bg: #fbeaea;
  --focus-ring: 0 0 0 3px rgba(31, 85, 72, 0.35);
}
</style>
