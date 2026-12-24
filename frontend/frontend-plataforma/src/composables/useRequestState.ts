import { ref, type Ref } from 'vue';

// Os dois estados que toda tela de dados repete, escritos uma vez:
//   useLoadState: carregar (com o esqueleto que só aparece se demorar)
//   useAction:    fazer algo a pedido do usuário (salvar, excluir, converter...)
// Cada composable de recurso (useServices, usePayments...) junta os dois com as suas URLs.

const SKELETON_DELAY_MS = 300;

/**
 * Estado de um carregamento: `loading`, `showLoading` e `error`.
 *
 * `showLoading` só liga depois de 300 ms, para respostas rápidas não piscarem um esqueleto.
 * Só a carga mais recente vale: a resposta lenta de uma carga antiga (troca de página, de filtro)
 * nunca sobrescreve os dados da nova.
 */
export function useLoadState() {
  const loading = ref(false);
  const showLoading = ref(false);
  const error = ref<string | null>(null);
  let latest = 0;

  /** Busca com `fetcher`, entrega o resultado a `apply` e, se falhar, mostra `errorMessage`. */
  async function run<T>(fetcher: () => Promise<T>, apply: (data: T) => void, errorMessage: string) {
    const mine = ++latest;
    loading.value = true;
    error.value = null;
    const skeletonTimer = setTimeout(() => {
      if (mine === latest && loading.value) showLoading.value = true;
    }, SKELETON_DELAY_MS);

    try {
      const data = await fetcher();
      if (mine === latest) apply(data);
    } catch {
      if (mine === latest) error.value = errorMessage;
    } finally {
      clearTimeout(skeletonTimer);
      if (mine === latest) {
        loading.value = false;
        showLoading.value = false;
      }
    }
  }

  return { loading, showLoading, error, run };
}

type ErrorMessage = string | ((error: unknown) => string);

/**
 * Estado de uma ação do usuário: `pending` (em andamento), `pendingId` (em qual item, para botões de
 * lista) e `error`.
 *
 * `run(tarefa, id?)` devolve o resultado da tarefa, ou `null` se ela falhou (o erro fica em `error`).
 * Várias ações podem dividir o mesmo `error` (criar, editar e excluir mostram no mesmo lugar).
 */
export function useAction(errorMessage: ErrorMessage, error: Ref<string | null> = ref(null)) {
  const pending = ref(false);
  const pendingId = ref<number | null>(null);

  async function run<T>(task: () => Promise<T>, id: number | null = null): Promise<T | null> {
    error.value = null;
    pending.value = true;
    pendingId.value = id;
    try {
      return await task();
    } catch (err) {
      error.value = typeof errorMessage === 'function' ? errorMessage(err) : errorMessage;
      return null;
    } finally {
      pending.value = false;
      pendingId.value = null;
    }
  }

  return { pending, pendingId, error, run };
}
