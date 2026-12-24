<script setup lang="ts">
import { ref, watch } from 'vue';
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import Button from '@/components/ui/Button.vue';
import { inputClass, labelClass } from '@/constants/formClasses';

const props = defineProps<{
  open: boolean;
  email: string;
  busy: boolean;
  error: string | null;
  notice: string | null;
}>();
const emit = defineEmits<{ confirm: [code: string]; resend: []; cancel: [] }>();

const code = ref('');

// Modal reaberto ou código novo enviado: o que estava digitado não vale mais.
watch(() => [props.open, props.notice], () => { code.value = ''; });

function onInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  // O maxlength do campo é folgado: 6 cortaria o último dígito de um "123 456" colado do e-mail.
  code.value = input.value.replace(/\D/g, '').slice(0, 6);
  input.value = code.value;
}

function submit(): void {
  if (code.value.length === 6) emit('confirm', code.value);
}
</script>

<template>
  <DialogRoot :open="open" @update:open="(value) => { if (!value) emit('cancel'); }">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-black/50" />
      <!-- Clicar fora não fecha: a pessoa sai para ler o e-mail e volta. -->
      <DialogContent
        class="login-light fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-surface p-6 shadow-lg focus:outline-none"
        @interact-outside.prevent
      >
        <DialogTitle class="font-display text-h6 text-text">Confirme seu acesso</DialogTitle>
        <DialogDescription class="mt-2 text-body-sm text-text-muted">
          Enviamos um código de 6 dígitos para <strong class="break-words text-text">{{ email }}</strong>. Ele vale 10 minutos.
        </DialogDescription>

        <form class="mt-4 space-y-3" :aria-busy="busy" @submit.prevent="submit">
          <div>
            <label for="login-code" :class="labelClass">Código</label>
            <input
              id="login-code"
              :value="code"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="12"
              required
              :aria-describedby="error ? 'login-code-error' : undefined"
              :class="[inputClass, 'text-center text-h5 tracking-[0.4em]']"
              @input="onInput"
            />
          </div>
          <p v-if="error" id="login-code-error" role="alert" class="rounded-md bg-error-bg px-3 py-2 text-body-sm text-error">{{ error }}</p>
          <p v-if="notice" role="status" class="text-body-sm text-text-muted">{{ notice }}</p>
          <Button type="submit" :loading="busy" :disabled="code.length !== 6" class="w-full">Confirmar</Button>
        </form>

        <div class="mt-3 flex justify-between">
          <Button variant="ghost" size="sm" :disabled="busy" @click="emit('resend')">Reenviar código</Button>
          <Button variant="ghost" size="sm" @click="emit('cancel')">Cancelar</Button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
