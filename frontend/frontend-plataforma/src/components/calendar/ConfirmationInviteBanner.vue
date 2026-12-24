<script setup lang="ts">
defineProps<{ whatsappUrl: string; confirmationUrl: string }>();
defineEmits<{ close: [] }>();
</script>

<template>
  <div role="status" class="mb-4 space-y-3 rounded-xl border border-border bg-surface p-4">
    <p class="text-body-sm text-text">Convite preparado. Abra o WhatsApp e envie a mensagem ao cliente. A confirmação será registrada quando ele responder pelo link.</p>
    <p v-if="confirmationUrl.includes('localhost')" class="text-caption text-text-muted">Ambiente local: o link só funciona neste computador. Para enviar a pacientes, configure o endereço público da Plataforma.</p>
    <div class="flex flex-wrap gap-3">
      <a :href="whatsappUrl" target="_blank" rel="noopener noreferrer" class="text-body-sm font-medium text-primary-700 underline">Abrir WhatsApp para enviar</a>
      <a :href="confirmationUrl" target="_blank" rel="noopener noreferrer" class="text-body-sm text-primary-700 underline">Visualizar link do paciente</a>
      <button type="button" class="text-body-sm text-text-muted" @click="$emit('close')">Fechar</button>
    </div>
  </div>
</template>
