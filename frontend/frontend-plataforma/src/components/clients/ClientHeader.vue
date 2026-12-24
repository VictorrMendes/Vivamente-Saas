<script setup lang="ts">
import { computed } from 'vue';
import { CalendarPlus, Mail, Phone, Wallet } from '@lucide/vue';
import { formatDate } from '@/lib/datetime';
import { initialsOf, phoneHref } from '@/lib/clientProfile';
import type { Client } from '@/types/client';

const props = defineProps<{ client: Client; age: number | null; deleting: boolean }>();
defineEmits<{ openPlan: []; requestDelete: [] }>();

const initials = computed(() => initialsOf(props.client.name));

function closeMenu(event: Event) {
  (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open');
}
</script>

<template>
  <!-- Cabeçalho: quem é, como falar, o que fazer agora -->
  <header class="mt-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
    <div class="flex min-w-0 items-center gap-4">
      <div
        class="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-600 font-display text-h5 text-text-inverse"
        aria-hidden="true"
      >
        {{ initials }}
      </div>
      <div class="min-w-0">
        <h1 class="truncate font-display text-h3 text-text">{{ client.name }}</h1>
        <p class="mt-0.5 text-body-sm text-text-muted">
          Cliente desde {{ formatDate(client.createdAt) }}<template v-if="age !== null"> · {{ age }} anos</template>
        </p>
        <div class="mt-2 flex flex-wrap gap-2">
          <a
            v-if="client.phone"
            :href="phoneHref(client.phone)"
            class="inline-flex items-center gap-1.5 rounded-pill border border-border px-2.5 py-1 text-caption text-text hover:bg-surface-sunken"
          >
            <Phone :size="14" aria-hidden="true" />{{ client.phone }}
          </a>
          <a
            v-if="client.email"
            :href="`mailto:${client.email}`"
            class="inline-flex max-w-full items-center gap-1.5 rounded-pill border border-border px-2.5 py-1 text-caption text-text hover:bg-surface-sunken"
          >
            <Mail :size="14" aria-hidden="true" /><span class="truncate">{{ client.email }}</span>
          </a>
        </div>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <RouterLink
        :to="`/agenda?client=${client.id}`"
        class="inline-flex h-10 items-center gap-2 rounded-md bg-primary-600 px-4 text-button font-medium text-text-inverse transition-colors hover:bg-primary-700"
      >
        <CalendarPlus :size="16" aria-hidden="true" />Nova consulta
      </RouterLink>
      <button
        type="button"
        class="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-surface px-4 text-button font-medium text-text transition-colors hover:bg-surface-sunken"
        @click="$emit('openPlan')"
      >
        <Wallet :size="16" aria-hidden="true" />Plano e pagamento
      </button>
      <details class="relative">
        <summary
          class="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-md border border-border text-text hover:bg-surface-sunken"
          aria-label="Mais ações do cliente"
        >•••</summary>
        <div class="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-border bg-surface p-2 shadow-lg">
          <button
            type="button"
            :disabled="deleting"
            class="w-full rounded-lg px-3 py-2 text-left text-body-sm text-error hover:bg-surface-sunken disabled:opacity-50"
            @click="$emit('requestDelete'); closeMenu($event)"
          >
            Excluir cliente
          </button>
        </div>
      </details>
    </div>
  </header>
</template>
