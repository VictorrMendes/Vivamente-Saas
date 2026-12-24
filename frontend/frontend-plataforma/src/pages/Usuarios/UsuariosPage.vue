<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ShieldCheck } from '@lucide/vue';
import { useUsers } from '@/composables/useUsers';
import { useAuthStore } from '@/stores/auth';
import { LIMITS } from '@/lib/fieldLimits';
import { inputClass, labelClass } from '@/constants/formClasses';
import type { ManagedUser, UserRole } from '@/types/auth';
import Badge from '@/components/ui/Badge.vue';
import Button from '@/components/ui/Button.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Pagination from '@/components/ui/Pagination.vue';
import Skeleton from '@/components/ui/Skeleton.vue';
import ModuleBanner from '@/components/layout/ModuleBanner.vue';

const ROLE_LABEL: Record<UserRole, string> = { ADMIN: 'Administrador', THERAPIST: 'Terapeuta' };

const auth = useAuthStore();
const { users, pagination, busyId, showLoading, error, pending, actionError, load, setActive, setRole, create, sendAccessEmail } = useUsers();

const page = ref(1);
const showForm = ref(false);
const email = ref('');
const role = ref<UserRole>('THERAPIST');
const notice = ref('');
const confirmation = ref<{ title: string; description: string; label: string; run: () => Promise<void> } | null>(null);

function changePage(next: number): void {
  page.value = next;
  load(next);
}

function askActive(user: ManagedUser): void {
  if (!user.active) {
    setActive(user.id, true);
    return;
  }
  confirmation.value = {
    title: 'Desativar conta',
    description: `${user.email} perde o acesso à plataforma até ser reativada.`,
    label: 'Desativar',
    run: () => setActive(user.id, false),
  };
}

function askRole(user: ManagedUser): void {
  const next: UserRole = user.role === 'ADMIN' ? 'THERAPIST' : 'ADMIN';
  confirmation.value = {
    title: `Tornar ${ROLE_LABEL[next].toLowerCase()}`,
    description: next === 'ADMIN'
      ? `${user.email} passa a administrar a plataforma e deixa de ver os próprios prontuários.`
      : `${user.email} perde o acesso de administrador.`,
    label: 'Trocar papel',
    run: () => setRole(user.id, next),
  };
}

async function resend(target: string, sentMessage: string, failedMessage: string): Promise<void> {
  notice.value = (await sendAccessEmail(target)) ? sentMessage : failedMessage;
}

async function handleCreate(): Promise<void> {
  const target = email.value.trim();
  notice.value = '';
  if (!target || !(await create(target, role.value))) return;
  showForm.value = false;
  email.value = '';
  await resend(
    target,
    `Conta criada. Enviamos a ${target} o link para definir a senha.`,
    'Conta criada, mas o e-mail de acesso não foi enviado. Use “Enviar e-mail de senha” na lista.',
  );
  load(page.value);
}

onMounted(() => load());
</script>

<template>
  <div>
    <ModuleBanner :icon="ShieldCheck" title="Usuários" subtitle="Quem pode entrar na plataforma e com qual papel." />

    <div class="mt-6 flex justify-end">
      <Button variant="primary" @click="showForm = !showForm">{{ showForm ? 'Cancelar' : '+ Novo usuário' }}</Button>
    </div>

    <form v-if="showForm" class="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4" @submit.prevent="handleCreate">
      <div class="min-w-0 flex-1 basis-60">
        <label for="user-email" :class="labelClass">E-mail</label>
        <input id="user-email" v-model="email" type="email" required autocomplete="off" :maxlength="LIMITS.email" :class="inputClass" />
      </div>
      <div class="basis-44">
        <label for="user-role" :class="labelClass">Papel</label>
        <select id="user-role" v-model="role" :class="inputClass">
          <option value="THERAPIST">Terapeuta</option>
          <option value="ADMIN">Administrador</option>
        </select>
      </div>
      <Button type="submit" :loading="pending">Criar conta</Button>
      <p class="basis-full text-caption text-text-muted">A pessoa recebe um e-mail para definir a própria senha.</p>
    </form>

    <p v-if="actionError" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">{{ actionError }}</p>
    <p v-if="notice" role="status" class="mt-4 rounded-md bg-info-bg px-4 py-3 text-body-sm text-info">{{ notice }}</p>
    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">{{ error }}</p>

    <div v-else-if="showLoading" class="mt-4 space-y-3" aria-busy="true">
      <Skeleton v-for="n in 5" :key="n" variant="card" />
    </div>

    <template v-else>
      <p v-if="pagination && users.length === 0" class="mt-6 text-body-sm text-text-muted">Nenhum usuário.</p>
      <ul v-else class="mt-4 divide-y divide-border rounded-lg border border-border bg-surface">
        <li v-for="user in users" :key="user.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <p class="min-w-0 flex-1 basis-60 truncate text-body-sm text-text">
            {{ user.email }}
            <span v-if="user.id === auth.user?.id" class="ml-1 text-caption text-text-muted">Você</span>
          </p>
          <Badge :variant="user.role === 'ADMIN' ? 'primary' : 'neutral'" size="sm">{{ ROLE_LABEL[user.role] }}</Badge>
          <Badge :variant="user.active ? 'success' : 'warning'" size="sm">{{ user.active ? 'Ativo' : 'Desativado' }}</Badge>
          <div class="flex w-full flex-wrap justify-end gap-1 sm:w-[28rem]">
            <Button variant="ghost" size="sm" @click="resend(user.email, `Link de senha enviado a ${user.email}.`, `Não foi possível enviar o e-mail a ${user.email}.`)">
              Enviar e-mail de senha
            </Button>
            <template v-if="user.id !== auth.user?.id">
              <Button variant="ghost" size="sm" :disabled="busyId !== null" @click="askRole(user)">
                Tornar {{ user.role === 'ADMIN' ? 'terapeuta' : 'administrador' }}
              </Button>
              <Button variant="ghost" size="sm" :loading="busyId === user.id" :disabled="busyId !== null" @click="askActive(user)">
                {{ user.active ? 'Desativar' : 'Reativar' }}
              </Button>
            </template>
          </div>
        </li>
      </ul>
      <Pagination v-if="pagination" :page="pagination.page" :total-pages="pagination.total_pages" @change="changePage" />
    </template>

    <ConfirmDialog
      :open="confirmation !== null"
      :title="confirmation?.title ?? ''"
      :description="confirmation?.description ?? ''"
      :confirm-label="confirmation?.label"
      @update:open="(open) => { if (!open) confirmation = null; }"
      @confirm="confirmation?.run()"
    />
  </div>
</template>
