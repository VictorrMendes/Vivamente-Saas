<script setup lang="ts">
import type { Avatar } from '@vivamente/design/avatar';
import { LIMITS } from '@/lib/fieldLimits';
import { photoFileProblem, photoToDataUrl } from '@/lib/photo';
import FieldCount from '@/components/ui/FieldCount.vue';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { FileEdit } from '@lucide/vue';
import { useMyPublicProfile } from '@/composables/useMyPublicProfile';
import { useSpecialties } from '@/composables/useSpecialties';
import { useServices } from '@/composables/useServices';
import Button from '@/components/ui/Button.vue';
import Badge from '@/components/ui/Badge.vue';
import Skeleton from '@/components/ui/Skeleton.vue';
import ModuleBanner from '@/components/layout/ModuleBanner.vue';
import AvatarEditor from './AvatarEditor.vue';
import LojaPreview from './LojaPreview.vue';
import { labelClass } from '@/constants/formClasses';

const { profile, showLoading, error, saving, saveError, saved, load, save } = useMyPublicProfile();
const { specialties, load: loadSpecialties } = useSpecialties();
const { services, error: servicesError, load: loadServices } = useServices();

// Só os campos confirmados em PATCH /professionals/{id}/public-profile
// (bio, photo_url, avatar, is_public, specialty_ids) — nome/slug não fazem parte
// desse endpoint, então ficam só como leitura aqui.
const form = reactive({
  photoUrl: '',
  avatar: null as Avatar | null,
  bio: '',
  isPublic: true,
  specialtyIds: [] as number[],
});

watch(
  profile,
  (value) => {
    if (!value) return;
    form.photoUrl = value.photoUrl ?? '';
    form.avatar = value.avatar ?? null;
    form.bio = value.bio;
    form.isPublic = value.isPublic;
    form.specialtyIds = [...value.specialtyIds];
  },
  { immediate: true },
);

const photoInput = ref<HTMLInputElement | null>(null);
const photoError = ref<string | null>(null);
async function handlePhotoChange(event: Event) {
  photoError.value = null;
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  const problem = photoFileProblem(file);
  if (problem) {
    photoError.value = problem;
    return;
  }
  try {
    // Reduz para o retrato da Loja (4:5, até 480x600): o Back guarda a foto no registro e a devolve inline no catálogo.
    form.photoUrl = await photoToDataUrl(file);
  } catch {
    photoError.value = 'Não foi possível processar essa imagem. Tente outra foto.';
  }
}

function removePhoto() {
  form.photoUrl = '';
  photoError.value = null;
}

function toggleSpecialty(id: number) {
  const index = form.specialtyIds.indexOf(id);
  if (index === -1) form.specialtyIds.push(id);
  else form.specialtyIds.splice(index, 1);
}

async function handleSave() {
  await save({ ...form });
}

// O que a Loja mostraria se a pessoa salvasse agora.
const previewProfessional = computed(() => ({
  slug: profile.value?.slug ?? '',
  fullName: profile.value?.fullName ?? '',
  bio: form.bio,
  photoUrl: form.photoUrl,
  avatar: form.avatar,
  registration: profile.value?.registration ?? '',
  specialties: specialties.value.filter((specialty) => form.specialtyIds.includes(specialty.id)),
  services: services.value.map((service) => ({ ...service, description: service.description ?? '' })),
}));

onMounted(() => {
  load();
  loadSpecialties();
  loadServices();
});
</script>

<template>
  <div>
    <ModuleBanner
      :icon="FileEdit"
      title="Minha Página"
      subtitle="Como você aparece pra quem visita vivamenteterapias.com.br."
    />

    <p v-if="error" role="alert" class="mt-4 rounded-md bg-error-bg px-4 py-3 text-body-sm text-error">
      {{ error }}
    </p>

    <div v-else-if="showLoading" class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2" aria-busy="true">
      <Skeleton variant="card" />
      <Skeleton variant="card" />
    </div>

    <div v-else-if="profile" class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <form class="space-y-4 rounded-lg border border-border bg-surface p-4" novalidate @submit.prevent="handleSave">
        <div>
          <label :class="labelClass">Foto</label>
          <div class="flex items-center gap-3">
            <div
              v-if="form.photoUrl"
              class="h-12 w-12 shrink-0 overflow-hidden rounded-pill bg-surface-sunken"
              aria-hidden="true"
            >
              <img :src="form.photoUrl" alt="" class="h-full w-full object-cover" />
            </div>
            <input
              id="photo-file"
              ref="photoInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="sr-only"
              @change="handlePhotoChange"
            />
            <Button type="button" variant="secondary" size="sm" @click="photoInput?.click()">
              {{ form.photoUrl ? 'Trocar foto' : 'Escolher foto' }}
            </Button>
            <Button v-if="form.photoUrl" type="button" variant="ghost" size="sm" @click="removePhoto">
              Remover
            </Button>
          </div>
          <p v-if="photoError" role="alert" class="mt-1 text-caption text-error">{{ photoError }}</p>
          <p v-else class="mt-1 text-caption text-text-muted">JPEG, PNG ou WebP, até 10 MB (a foto é reduzida automaticamente).</p>
        </div>

        <AvatarEditor v-model="form.avatar" :has-photo="Boolean(form.photoUrl)" />

        <div>
          <label for="my-bio" :class="labelClass">Bio</label>
          <textarea
            :maxlength="LIMITS.bio"
            id="my-bio"
            v-model="form.bio"
            rows="4"
            class="w-full rounded-md border border-border bg-surface px-3 py-2 text-body text-text focus-visible:border-primary-600"
          />
          <FieldCount :value="form.bio" :max="LIMITS.bio" />
        </div>

        <div>
          <span :class="labelClass">Especialidades</span>
          <div class="flex flex-wrap gap-3">
            <label
              v-for="specialty in specialties"
              :key="specialty.id"
              class="flex items-center gap-2 rounded-md border border-border bg-surface-sunken px-3 py-1.5 text-body-sm text-text"
            >
              <input
                type="checkbox"
                :checked="form.specialtyIds.includes(specialty.id)"
                class="h-4 w-4 rounded border-border"
                @change="toggleSpecialty(specialty.id)"
              />
              {{ specialty.name }}
            </label>
            <p v-if="specialties.length === 0" class="text-body-sm text-text-muted">
              Nenhuma especialidade cadastrada ainda.
            </p>
          </div>
        </div>

        <label class="flex items-center gap-2 text-body-sm text-text">
          <input v-model="form.isPublic" type="checkbox" class="h-4 w-4 rounded border-border" />
          Visível na página pública
        </label>

        <p v-if="saveError" role="alert" class="text-body-sm text-error">{{ saveError }}</p>
        <p v-if="saved" role="status" class="text-body-sm text-success">Página atualizada.</p>
        <Button type="submit" :loading="saving">Salvar alterações</Button>
      </form>

      <div class="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p class="text-label uppercase tracking-label text-text-muted">Prévia da página pública</p>
          <Badge :variant="form.isPublic ? 'success' : 'neutral'" size="sm">
            {{ form.isPublic ? 'Visível' : 'Oculto' }}
          </Badge>
          <p class="text-caption text-text-muted">vivamenteterapias.com.br/{{ profile.slug }}</p>
        </div>
        <p v-if="servicesError" role="alert" class="mb-2 text-body-sm text-error">
          Não foi possível carregar os atendimentos: a prévia está sem eles.
        </p>
        <LojaPreview :professional="previewProfessional" />
      </div>
    </div>
  </div>
</template>
