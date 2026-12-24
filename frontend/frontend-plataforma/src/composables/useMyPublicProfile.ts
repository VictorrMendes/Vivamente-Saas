import { normalizeProfessional, type ProfessionalResponse } from '@/types/professional';
import { ref } from 'vue';
import { backApi } from '@/services/api/client';
import type { ApiEnvelope, PaginatedEnvelope } from '@/types/api';
import type { Professional, PublicProfilePatch } from '@/types/professional';
import { useAction, useLoadState } from './useRequestState';

export function useMyPublicProfile() {
  const profile = ref<Professional | null>(null);
  const page = useLoadState();
  const saved = ref(false);
  const saving = useAction('Não foi possível salvar sua página. Tente novamente.');

  // O id do Professional é diferente do id do User (/me) — não dá pra montar a URL direto.
  // GET /professionals sem filtro já vem escopado pro próprio registro quando quem chama é THERAPIST.
  const load = () =>
    page.run(
      () => backApi<PaginatedEnvelope<ProfessionalResponse>>('/api/v1/professionals?per_page=1'),
      (res) => {
        profile.value = res.data[0] ? normalizeProfessional(res.data[0]) : null;
        if (!profile.value) page.error.value = 'Nenhum perfil profissional encontrado pra sua conta.';
      },
      'Não foi possível carregar sua página. Tente novamente em instantes.',
    );

  async function save(patch: PublicProfilePatch) {
    if (!profile.value) return false;
    saved.value = false;
    const res = await saving.run(() =>
      backApi<ApiEnvelope<ProfessionalResponse>>(`/api/v1/professionals/${profile.value!.id}/public-profile`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    );
    if (!res) return false;
    profile.value = normalizeProfessional(res.data);
    saved.value = true;
    return true;
  }

  return {
    profile,
    loading: page.loading,
    showLoading: page.showLoading,
    error: page.error,
    saving: saving.pending,
    saveError: saving.error,
    saved,
    load,
    save,
  };
}
