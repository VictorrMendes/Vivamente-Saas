import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useAction, useLoadState } from './useRequestState';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('useLoadState', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('entrega os dados e desliga o loading', async () => {
    const state = useLoadState();
    const seen: number[] = [];
    await state.run(async () => 42, (data) => seen.push(data), 'falhou');
    expect(seen).toEqual([42]);
    expect(state.loading.value).toBe(false);
    expect(state.error.value).toBeNull();
  });

  it('resposta rápida não pisca esqueleto; lenta (mais de 300 ms) mostra e depois esconde', async () => {
    const state = useLoadState();
    const slow = deferred<string>();
    const running = state.run(() => slow.promise, () => {}, 'falhou');
    expect(state.loading.value).toBe(true);
    expect(state.showLoading.value).toBe(false);

    await vi.advanceTimersByTimeAsync(299);
    expect(state.showLoading.value).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.showLoading.value).toBe(true);

    slow.resolve('ok');
    await running;
    expect([state.loading.value, state.showLoading.value]).toEqual([false, false]);
  });

  it('falha vira a mensagem de erro e não chama apply; nova carga limpa o erro', async () => {
    const state = useLoadState();
    const apply = vi.fn();
    await state.run(() => Promise.reject(new Error('rede')), apply, 'Não foi possível carregar.');
    expect(state.error.value).toBe('Não foi possível carregar.');
    expect(apply).not.toHaveBeenCalled();

    await state.run(async () => 1, apply, 'x');
    expect(state.error.value).toBeNull();
  });

  it('só a carga mais recente vale: resposta antiga e lenta não sobrescreve a nova', async () => {
    const state = useLoadState();
    const old = deferred<string>();
    const applied: string[] = [];
    const first = state.run(() => old.promise, (data) => applied.push(data), 'falhou');
    await state.run(async () => 'novo', (data) => applied.push(data), 'falhou');

    old.resolve('antigo');
    await first;
    expect(applied).toEqual(['novo']);
    expect(state.loading.value).toBe(false);
  });

  it('erro de carga antiga também é ignorado', async () => {
    const state = useLoadState();
    const old = deferred<string>();
    const first = state.run(() => old.promise, () => {}, 'falha antiga');
    await state.run(async () => 'ok', () => {}, 'falha nova');

    old.reject(new Error('tarde demais'));
    await first;
    expect(state.error.value).toBeNull();
  });
});

describe('useAction', () => {
  it('devolve o resultado e controla o pending', async () => {
    const action = useAction('falhou');
    const running = action.run(async () => 'salvo');
    expect(action.pending.value).toBe(true);
    expect(await running).toBe('salvo');
    expect(action.pending.value).toBe(false);
    expect(action.error.value).toBeNull();
  });

  it('falha devolve null e guarda a mensagem; a próxima tentativa limpa o erro', async () => {
    const action = useAction('Não foi possível salvar.');
    expect(await action.run(() => Promise.reject(new Error('x')))).toBeNull();
    expect(action.error.value).toBe('Não foi possível salvar.');
    expect(action.pending.value).toBe(false);

    await action.run(async () => 1);
    expect(action.error.value).toBeNull();
  });

  it('mensagem pode depender do erro recebido', async () => {
    const action = useAction((err) => (err instanceof RangeError ? 'fora do limite' : 'genérico'));
    await action.run(() => Promise.reject(new RangeError('x')));
    expect(action.error.value).toBe('fora do limite');
    await action.run(() => Promise.reject(new Error('y')));
    expect(action.error.value).toBe('genérico');
  });

  it('pendingId diz em qual item da lista a ação está rodando', async () => {
    const action = useAction('falhou');
    const slow = deferred<void>();
    const running = action.run(() => slow.promise, 7);
    expect(action.pendingId.value).toBe(7);
    slow.resolve();
    await running;
    expect(action.pendingId.value).toBeNull();
  });

  it('ações que dividem o mesmo erro (criar e excluir mostram no mesmo lugar)', async () => {
    const shared = ref<string | null>(null);
    const save = useAction('erro ao salvar', shared);
    const remove = useAction('erro ao excluir', shared);
    await save.run(() => Promise.reject(new Error('x')));
    expect(shared.value).toBe('erro ao salvar');
    await remove.run(() => Promise.reject(new Error('x')));
    expect(shared.value).toBe('erro ao excluir');
    await remove.run(async () => 1);
    expect(shared.value).toBeNull();
  });
});
