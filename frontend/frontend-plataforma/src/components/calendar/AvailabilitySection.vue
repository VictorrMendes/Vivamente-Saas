<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { useAvailability } from '@/composables/useAvailability';
import { useToast } from '@/composables/useToast';
import { toDateOnly } from '@/lib/datetime';
import { labelClass } from '@/constants/formClasses';
import AvailabilityList from '@/components/calendar/AvailabilityList.vue';
import Button from '@/components/ui/Button.vue';
import Skeleton from '@/components/ui/Skeleton.vue';

const toast = useToast();
const { slots, showLoading, error, saving, saveError, removingId, load, create, remove, toggleBlock } = useAvailability();

const form = reactive({ date: toDateOnly(new Date()), startTime: '09:00', endTime: '12:00' });
const formError = ref<string | null>(null);

async function addSlot(slot: { date: string; startTime: string; endTime: string }) {
  const ok = await create({
    startsAt: new Date(`${slot.date}T${slot.startTime}:00`).toISOString(),
    endsAt: new Date(`${slot.date}T${slot.endTime}:00`).toISOString(),
  });
  if (ok) toast.success('Horário adicionado.');
  return ok;
}

function submitForm() {
  formError.value = null;
  // Campo de data ou hora apagado gera data inválida (toISOString lançaria RangeError sem aviso).
  if (!form.date || !form.startTime || !form.endTime) {
    formError.value = 'Informe a data e os horários de início e fim.';
    return;
  }
  if (form.endTime <= form.startTime) {
    formError.value = 'O horário final precisa ser depois do inicial.';
    return;
  }
  addSlot(form);
}

watch(saveError, (message) => { if (message) toast.error(message); });
onMounted(load);

const inputClass = 'h-10 rounded-md border border-border bg-surface px-3 text-body text-text focus-visible:border-primary-600';
</script>

<template>
  <section aria-labelledby="availability-title" class="rounded-lg border border-border bg-surface">
    <header class="border-b border-border px-4 py-4">
      <h2 id="availability-title" class="font-display text-h5 text-text">Disponibilidade</h2>
      <p class="text-caption text-text-muted">Horários livres pra atendimento. Bloqueie um horário sem excluí-lo se precisar se ausentar.</p>
    </header>

    <p v-if="error" role="alert" class="m-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
      {{ error }}
    </p>

    <div v-else-if="showLoading" class="space-y-2 p-4" aria-busy="true">
      <Skeleton v-for="n in 3" :key="n" variant="card" />
    </div>

    <template v-else>
      <!-- O "+" dentro da coluna do dia usa a mesma criação (addSlot), sem passar pelo formulário abaixo. -->
      <AvailabilityList
        :slots="slots"
        :pending-id="removingId"
        :submit-slot="addSlot"
        :saving="saving"
        @remove="remove"
        @toggle-block="toggleBlock"
      />

      <form class="flex flex-wrap items-end gap-3 border-t border-border p-4" novalidate @submit.prevent="submitForm">
        <div>
          <label for="slot-date" :class="labelClass">Data</label>
          <input id="slot-date" v-model="form.date" type="date" required :class="inputClass" />
        </div>
        <div>
          <label for="slot-start" :class="labelClass">Início</label>
          <input id="slot-start" v-model="form.startTime" type="time" required :class="inputClass" />
        </div>
        <div>
          <label for="slot-end" :class="labelClass">Fim</label>
          <input id="slot-end" v-model="form.endTime" type="time" required :class="inputClass" />
        </div>
        <Button type="submit" size="md" :loading="saving">Adicionar horário</Button>
      </form>

      <p v-if="formError" role="alert" class="px-4 pb-3 text-body-sm text-error">{{ formError }}</p>
    </template>
  </section>
</template>
