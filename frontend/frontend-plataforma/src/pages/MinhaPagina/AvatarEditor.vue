<script setup lang="ts">
import { avatarDrawing, avatarOptions, chairMarkup, closedBookMarkup, type Avatar } from '@vivamente/design/avatar';
import { labelClass } from '@/constants/formClasses';

defineProps<{ modelValue: Avatar | null; hasPhoto: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: Avatar | null] }>();

// Só textos do módulo de desenho vão para v-html.
const cards = [
  {
    id: null,
    label: 'Sem desenho (poltrona vazia)',
    markup: `<rect width="384" height="480" fill="#e4e0d3"/>${chairMarkup('#a96244', '#8d4e36')}${closedBookMarkup}`,
  },
  ...avatarOptions.map((option) => ({ ...option, markup: avatarDrawing(option.id)!.markup })),
];
</script>

<template>
  <fieldset>
    <legend :class="labelClass">Desenho</legend>
    <p class="text-caption text-text-muted">
      Escolha quem aparece na sua página quando não há foto.
    </p>
    <p v-if="hasPhoto" class="mt-1 text-caption text-text-muted">Como você tem foto, sua foto aparece no lugar do desenho.</p>

    <div class="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
      <label v-for="card in cards" :key="card.label" class="cursor-pointer">
        <input
          type="radio"
          name="avatar"
          class="peer sr-only"
          :checked="modelValue === card.id"
          @change="emit('update:modelValue', card.id)"
        />
        <span
          class="block overflow-hidden rounded-t-pill rounded-b-md border-4 border-transparent peer-checked:border-primary-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-600"
        >
          <svg viewBox="0 0 384 480" aria-hidden="true" class="block w-full" v-html="card.markup" />
        </span>
        <span class="sr-only">{{ card.label }}</span>
      </label>
    </div>
  </fieldset>
</template>
