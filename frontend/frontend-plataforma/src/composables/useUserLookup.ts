import { getCurrentScope, onScopeDispose, ref } from 'vue';
import { backApi } from '@/services/api/client';
import type { PaginatedEnvelope } from '@/types/api';

// Contrato de GET /api/v1/users (apps/accounts/serializers.py::UserSerializer,
// ADMIN-only) — não confundir com o Professional: esse é o User local (conta
// de acesso), usado aqui só pra achar o id numérico a informar em "user" na
// criação de um Professional. Só contas ativas de terapeuta: o Back recusa ADMIN e inativo
// (ProfessionalWriteSerializer.validate_user).
export interface UserLookupResult {
  id: number;
  email: string;
  role: 'ADMIN' | 'THERAPIST';
  active: boolean;
}

export function useUserLookup() {
  const results = ref<UserLookupResult[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);
  let version = 0;

  function invalidate() {
    version += 1;
    results.value = [];
    error.value = null;
    loading.value = false;
  }
  if (getCurrentScope()) onScopeDispose(invalidate);

  async function search(email: string) {
    invalidate();
    const current = version;
    if (!email.trim()) {
      results.value = [];
      return;
    }
    loading.value = true;
    try {
      const res = await backApi<PaginatedEnvelope<UserLookupResult>>(
        `/api/v1/users?search=${encodeURIComponent(email)}&role=THERAPIST&active=true&per_page=10`,
      );
      if (current === version) results.value = res.data;
    } catch {
      if (current !== version) return;
      error.value = 'Não foi possível buscar o usuário. Tente novamente.';
      results.value = [];
    } finally {
      if (current === version) loading.value = false;
    }
  }

  return { results, loading, error, search, invalidate };
}
