<script setup lang="ts">
import { reactive, ref } from 'vue';
import { LIMITS } from '@/lib/fieldLimits';
import { formatDate } from '@/lib/datetime';
import { inputClass, labelClass } from '@/constants/formClasses';
import type { Client, NewClient } from '@/types/client';
import Button from '@/components/ui/Button.vue';
import FieldCount from '@/components/ui/FieldCount.vue';

// `save` devolve se deu certo: só então o card volta do modo edição para a leitura.
const props = defineProps<{ client: Client; age: number | null; saving: boolean; save: (data: NewClient) => Promise<boolean> }>();

const editing = ref(false);
const form = reactive({ name: '', email: '', phone: '', birthDate: '', document: '', administrativeNotes: '' });
const formError = ref<string | null>(null);

function startEdit() {
  form.name = props.client.name;
  form.email = props.client.email;
  form.phone = props.client.phone;
  form.birthDate = props.client.birthDate ?? '';
  form.document = props.client.document ?? '';
  form.administrativeNotes = props.client.administrativeNotes ?? '';
  editing.value = true;
}

async function submit() {
  formError.value = null;
  if (!form.name.trim()) { formError.value = 'Informe o nome do cliente.'; return; }
  if (!form.email.trim()) { formError.value = 'Informe o e-mail do cliente.'; return; }
  if (!form.phone.trim()) { formError.value = 'Informe o telefone do cliente.'; return; }
  const ok = await props.save({
    name: form.name,
    email: form.email,
    phone: form.phone,
    birthDate: form.birthDate || undefined,
    document: form.document || undefined,
    administrativeNotes: form.administrativeNotes || undefined,
  });
  if (ok) editing.value = false;
}
</script>

<template>
  <div class="rounded-lg border border-border bg-surface p-5">
    <div class="mb-4 flex items-center justify-between">
      <h2 class="font-display text-h6 text-text">Dados do cliente</h2>
      <Button v-if="!editing" variant="ghost" size="sm" @click="startEdit">Editar</Button>
    </div>

    <form v-if="editing" class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="submit">
      <div class="sm:col-span-2">
        <label for="edit-name" :class="labelClass">Nome</label>
        <input :maxlength="LIMITS.name" id="edit-name" v-model="form.name" type="text" required :class="inputClass" />
      </div>
      <div>
        <label for="edit-email" :class="labelClass">E-mail</label>
        <input :maxlength="LIMITS.email" id="edit-email" v-model="form.email" type="email" required :class="inputClass" />
      </div>
      <div>
        <label for="edit-phone" :class="labelClass">Telefone</label>
        <input :maxlength="LIMITS.phone" id="edit-phone" v-model="form.phone" type="tel" required :class="inputClass" />
      </div>
      <div>
        <label for="edit-birth" :class="labelClass">Nascimento</label>
        <input id="edit-birth" v-model="form.birthDate" type="date" :class="inputClass" />
      </div>
      <div>
        <label for="edit-document" :class="labelClass">Documento</label>
        <input :maxlength="LIMITS.document" id="edit-document" v-model="form.document" type="text" :class="inputClass" />
      </div>
      <div class="sm:col-span-2">
        <label for="edit-notes" :class="labelClass">Observações administrativas</label>
        <textarea
          :maxlength="LIMITS.notes"
          id="edit-notes"
          v-model="form.administrativeNotes"
          rows="3"
          class="w-full rounded-md border border-border bg-surface px-3 py-2 text-body text-text focus-visible:border-primary-600"
        />
        <FieldCount :value="form.administrativeNotes" :max="LIMITS.notes" />
      </div>
      <p v-if="formError" role="alert" class="text-body-sm text-error sm:col-span-2">{{ formError }}</p>
      <div class="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" :loading="saving">Salvar</Button>
        <Button type="button" size="sm" variant="ghost" @click="editing = false">Cancelar</Button>
      </div>
    </form>

    <dl v-else class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      <div>
        <dt class="text-label uppercase tracking-label text-text-muted">E-mail</dt>
        <dd class="mt-0.5 break-words text-body text-text">{{ client.email || '—' }}</dd>
      </div>
      <div>
        <dt class="text-label uppercase tracking-label text-text-muted">Telefone</dt>
        <dd class="mt-0.5 text-body text-text">{{ client.phone || '—' }}</dd>
      </div>
      <div>
        <dt class="text-label uppercase tracking-label text-text-muted">Nascimento</dt>
        <dd class="mt-0.5 text-body text-text">
          <template v-if="client.birthDate">{{ formatDate(client.birthDate) }}<span v-if="age !== null" class="text-text-muted"> ({{ age }} anos)</span></template>
          <template v-else>—</template>
        </dd>
      </div>
      <div>
        <dt class="text-label uppercase tracking-label text-text-muted">Documento</dt>
        <dd class="mt-0.5 text-body text-text">{{ client.document || '—' }}</dd>
      </div>
      <div v-if="client.administrativeNotes" class="sm:col-span-2">
        <dt class="text-label uppercase tracking-label text-text-muted">Observações administrativas</dt>
        <dd class="mt-1 whitespace-pre-wrap rounded-md bg-surface-sunken p-3 text-body-sm text-text">{{ client.administrativeNotes }}</dd>
      </div>
    </dl>
  </div>
</template>
