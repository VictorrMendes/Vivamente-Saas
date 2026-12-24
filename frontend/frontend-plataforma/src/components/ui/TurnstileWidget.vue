<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { loadTurnstile, type TurnstileApi } from '@/lib/turnstile';

const props = defineProps<{ siteKey: string }>();
// Token vazio: ainda não resolvido, expirado ou com erro.
const emit = defineEmits<{ token: [value: string] }>();

const box = ref<HTMLElement | null>(null);
const failed = ref(false);
let turnstile: TurnstileApi | undefined;
let widgetId: string | undefined;
let unmounted = false;

onMounted(async () => {
  try {
    turnstile = await loadTurnstile();
  } catch {
    failed.value = true;
    return;
  }
  if (unmounted || !box.value) return;
  widgetId = turnstile.render(box.value, {
    sitekey: props.siteKey,
    theme: 'light',
    language: 'pt-br',
    callback: (token) => {
      failed.value = false;
      emit('token', token);
    },
    'expired-callback': () => emit('token', ''),
    'error-callback': () => {
      failed.value = true;
      emit('token', '');
    },
  });
});

onBeforeUnmount(() => {
  unmounted = true;
  if (widgetId) turnstile?.remove(widgetId);
});
</script>

<template>
  <div>
    <div ref="box" />
    <p v-if="failed" role="alert" class="rounded-md bg-error-bg px-3 py-2 text-body-sm text-error">
      Não foi possível carregar a verificação. Recarregue a página e tente de novo.
    </p>
  </div>
</template>
