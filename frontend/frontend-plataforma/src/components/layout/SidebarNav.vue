<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router';
import type { LucideIcon } from '@lucide/vue';
import Badge from '@/components/ui/Badge.vue';

defineProps<{
  items: Array<{ to: string; label: string; icon: LucideIcon; number: string; comingSoon?: boolean }>;
}>();

const emit = defineEmits<{ navigate: [] }>();

// Marca a seção também nas telas internas (ex.: /clientes/6). Rotas fora do prefixo dizem a seção em meta.
const route = useRoute();
function isCurrent(to: string) {
  const path = (route.meta.section as string | undefined) ?? route.path;
  return path === to || path.startsWith(`${to}/`);
}
</script>

<template>
  <nav class="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
    <RouterLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-body-sm transition-colors"
      :class="isCurrent(item.to) ? 'bg-primary-700 font-medium text-text-inverse' : 'text-primary-200 hover:bg-primary-800 hover:text-text-inverse'"
      :aria-current="isCurrent(item.to) ? 'page' : undefined"
      @click="emit('navigate')"
    >
      <component :is="item.icon" :size="18" aria-hidden="true" />
      <span class="flex-1 truncate">{{ item.label }}</span>
      <Badge v-if="item.comingSoon" variant="secondary" size="sm">Em breve</Badge>
      <span v-else class="text-caption text-primary-400">{{ item.number }}</span>
    </RouterLink>
  </nav>
</template>
