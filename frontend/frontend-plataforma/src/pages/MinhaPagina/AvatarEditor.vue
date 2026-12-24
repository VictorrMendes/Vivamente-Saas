<script setup lang="ts">
import { computed } from 'vue';
import { avatarChoices, avatarDrawing, type Avatar } from '@vivamente/design/avatar';
import Button from '@/components/ui/Button.vue';
import { labelClass } from '@/constants/formClasses';

const props = defineProps<{ modelValue: Avatar | null; hasPhoto: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: Avatar | null] }>();

const drawing = computed(() => avatarDrawing(props.modelValue));

// Ponto de partida do editor: nada é publicado antes de a pessoa salvar.
const start = () => emit('update:modelValue', { hair: 0, beard: 0, skin: 0, hair_color: 0, outfit: 0, chair: 0 });
const choose = (key: keyof Avatar, index: number) => emit('update:modelValue', { ...props.modelValue!, [key]: index });
</script>

<template>
  <div>
    <span :class="labelClass">Desenho</span>
    <p class="text-caption text-text-muted">
      Aparece na sua página quando não há foto. Sem desenho, aparece uma poltrona vazia.
    </p>
    <p v-if="hasPhoto" class="mt-1 text-caption text-text-muted">Como você tem foto, sua foto aparece no lugar do desenho.</p>

    <Button v-if="!modelValue || !drawing" type="button" variant="secondary" size="sm" class="mt-2" @click="start">
      Montar desenho
    </Button>
    <!-- lado a lado a partir de sm: a prévia fica à vista enquanto a pessoa percorre as opções -->
    <div v-else class="mt-3 sm:flex sm:items-start sm:gap-4">
      <svg
        viewBox="0 0 384 480"
        role="img"
        aria-label="Prévia do seu desenho"
        class="mb-3 h-60 w-48 rounded-md sm:sticky sm:top-20 sm:mb-0 sm:h-52 sm:w-40 sm:shrink-0"
        v-html="drawing.markup"
      />
      <div class="min-w-0 flex-1 space-y-3">
        <fieldset v-for="choice in avatarChoices" :key="choice.key">
          <legend class="mb-1 text-body-sm text-text">{{ choice.label }}</legend>
          <div class="flex flex-wrap gap-2">
            <label
              v-for="(option, index) in choice.options"
              :key="option.label"
              class="flex items-center gap-2 rounded-md border border-border bg-surface-sunken px-3 py-1.5 text-body-sm text-text"
            >
              <input
                type="radio"
                :name="`avatar-${choice.key}`"
                :checked="modelValue[choice.key] === index"
                class="h-4 w-4"
                @change="choose(choice.key, index)"
              />
              <span
                v-if="option.color"
                class="h-4 w-4 rounded-pill border border-border"
                :style="{ backgroundColor: option.color }"
                aria-hidden="true"
              />
              {{ option.label }}
            </label>
          </div>
        </fieldset>
        <Button type="button" variant="ghost" size="sm" @click="emit('update:modelValue', null)">Remover desenho</Button>
      </div>
    </div>
  </div>
</template>
