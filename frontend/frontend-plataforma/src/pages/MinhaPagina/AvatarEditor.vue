<script setup lang="ts">
import { computed, ref } from 'vue';
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui';
import { X } from '@lucide/vue';
import { avatarDrawing, avatarOptions, chairMarkup, closedBookMarkup, type Avatar } from '@vivamente/design/avatar';
import Button from '@/components/ui/Button.vue';
import { labelClass } from '@/constants/formClasses';

const props = defineProps<{ modelValue: Avatar | null; hasPhoto: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: Avatar | null] }>();

// Só textos do módulo de desenho vão para v-html.
const emptyChair = {
  id: null,
  label: 'Sem avatar (poltrona vazia)',
  markup: `<rect width="384" height="480" fill="#e4e0d3"/>${chairMarkup('#a96244', '#8d4e36')}${closedBookMarkup}`,
};
const cards = [emptyChair, ...avatarOptions.map((option) => ({ ...option, markup: avatarDrawing(option.id)!.markup }))];
const current = computed(() => cards.find((card) => card.id === props.modelValue) ?? emptyChair);

const open = ref(false);
function choose(id: Avatar | null) {
  emit('update:modelValue', id);
  open.value = false;
}
</script>

<template>
  <div>
    <span :class="labelClass">Avatar</span>
    <div class="flex items-center gap-3">
      <svg
        data-current-avatar
        viewBox="0 0 384 480"
        role="img"
        :aria-label="current.label"
        class="h-20 w-16 shrink-0 rounded-b-md rounded-t-pill"
        v-html="current.markup"
      />
      <DialogRoot v-model:open="open">
        <DialogTrigger as-child>
          <Button type="button" variant="secondary" size="sm">Escolher avatar</Button>
        </DialogTrigger>
        <DialogPortal>
          <DialogOverlay class="fixed inset-0 z-40 bg-black/50" />
          <DialogContent
            class="fixed left-1/2 top-1/2 z-50 max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-border bg-surface p-6 shadow-lg focus:outline-none"
          >
            <div class="flex items-start justify-between gap-4">
              <div>
                <DialogTitle class="font-display text-h6 text-text">Escolher avatar</DialogTitle>
                <DialogDescription class="mt-1 text-body-sm text-text-muted">
                  A escolha vale depois de salvar a página.
                </DialogDescription>
              </div>
              <DialogClose class="rounded p-1 text-text-muted hover:text-text" aria-label="Fechar">
                <X :size="18" aria-hidden="true" />
              </DialogClose>
            </div>

            <div class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
              <button
                v-for="card in cards"
                :key="card.label"
                type="button"
                :aria-pressed="card.id === modelValue"
                class="block overflow-hidden rounded-b-md rounded-t-pill border-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                :class="card.id === modelValue ? 'border-primary-600' : 'border-transparent hover:border-border'"
                @click="choose(card.id)"
              >
                <svg viewBox="0 0 384 480" aria-hidden="true" class="block w-full" v-html="card.markup" />
                <span class="sr-only">{{ card.label }}</span>
              </button>
            </div>
          </DialogContent>
        </DialogPortal>
      </DialogRoot>
    </div>
    <p class="mt-1 text-caption text-text-muted">
      {{ hasPhoto ? 'Como você tem foto, sua foto aparece no lugar do avatar.' : 'Aparece na sua página quando não há foto.' }}
    </p>
  </div>
</template>
