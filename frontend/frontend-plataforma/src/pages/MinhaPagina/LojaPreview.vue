<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import LojaProfile, { type PreviewProfessional } from './LojaProfile.vue';
import { lojaCss } from './lojaStyles';

defineProps<{ professional: PreviewProfessional }>();

// O perfil é desenhado num iframe com largura de tela de verdade (as media queries da Loja valem
// como lá) e reduzido para caber na coluna. Em coluna estreita, usa a largura de um celular.
const box = ref<HTMLElement | null>(null);
const boxWidth = ref(0);
const frameWidth = computed(() => (boxWidth.value && boxWidth.value < 500 ? 390 : 1280));
const scale = computed(() => (boxWidth.value ? boxWidth.value / frameWidth.value : 1));

let observer: ResizeObserver | undefined;
onMounted(() => {
  if (typeof ResizeObserver === 'undefined' || !box.value) return;
  observer = new ResizeObserver(([entry]) => (boxWidth.value = entry!.contentRect.width));
  observer.observe(box.value);
});
onBeforeUnmount(() => observer?.disconnect());

const target = shallowRef<HTMLElement | null>(null);
const onLoad = (event: Event) => (target.value = (event.target as HTMLIFrameElement).contentDocument?.body ?? null);
const fontsHref = document.querySelector<HTMLLinkElement>('link[href^="https://fonts.googleapis.com/css2"]')?.href;
</script>

<template>
  <div ref="box" class="relative h-[75vh] overflow-hidden rounded-lg border border-border">
    <!-- sem scripts: o iframe só recebe o que o Vue desenha nele -->
    <iframe
      title="Prévia da sua página na loja"
      sandbox="allow-same-origin"
      srcdoc="<!doctype html><html lang='pt-BR'><head></head><body></body></html>"
      class="absolute left-0 top-0 origin-top-left border-0"
      :style="{ width: `${frameWidth}px`, height: `${100 / scale}%`, transform: `scale(${scale})` }"
      @load="onLoad"
    />
    <Teleport v-if="target" :to="target">
      <component :is="'style'">{{ lojaCss }}</component>
      <link v-if="fontsHref" rel="stylesheet" :href="fontsHref" />
      <LojaProfile :professional="professional" />
    </Teleport>
  </div>
</template>
