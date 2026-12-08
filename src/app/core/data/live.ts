import { computed, effect, signal, type Signal } from '@angular/core';
import { onSnapshot, type DocumentReference, type Query } from 'firebase/firestore';
import type { WithId } from '../models';

export type Live<T> =
  | { readonly state: 'idle' }
  | { readonly state: 'loading' }
  | { readonly state: 'missing' }
  | { readonly state: 'error'; readonly error: unknown }
  | { readonly state: 'ready'; readonly data: T };

export const IDLE: Live<never> = { state: 'idle' };
export const LOADING: Live<never> = { state: 'loading' };
export const MISSING: Live<never> = { state: 'missing' };

export function dataOf<T>(live: Live<T>): T | null {
  return live.state === 'ready' ? live.data : null;
}

/**
 * Conecta uma fonte reativa a um listener `onSnapshot`.
 * Garante que o valor exposto SEMPRE pertence à referência atual: quando a
 * referência muda, o valor vira 'loading' imediatamente (nunca mostra dados
 * da referência anterior, ex.: o amigo secreto da rodada antiga).
 */
function connect<K, T>(
  keyFn: () => K | null,
  equal: (a: K | null, b: K | null) => boolean,
  listen: (key: K, next: (value: Live<T>) => void) => () => void,
): Signal<Live<T>> {
  const key = computed(keyFn, { equal });
  const raw = signal<{ key: K | null; value: Live<T> }>({ key: null, value: IDLE });

  effect((onCleanup) => {
    const current = key();
    if (current === null) {
      raw.set({ key: null, value: IDLE });
      return;
    }
    raw.set({ key: current, value: LOADING });
    const stop = listen(current, (value) => raw.set({ key: current, value }));
    onCleanup(stop);
  });

  return computed(() => {
    const current = key();
    if (current === null) return IDLE;
    const { key: owner, value } = raw();
    return owner !== null && equal(owner, current) ? value : LOADING;
  });
}

/** Documento em tempo real exposto como Signal. `null` = não escutar ('idle'). */
export function liveDoc<T>(refFn: () => DocumentReference | null): Signal<Live<T>> {
  return connect<DocumentReference, T>(
    refFn,
    (a, b) => (a?.path ?? null) === (b?.path ?? null),
    (ref, next) =>
      onSnapshot(
        ref,
        (snap) => next(snap.exists() ? { state: 'ready', data: snap.data() as T } : MISSING),
        (error) => next({ state: 'error', error }),
      ),
  );
}

/** Consulta em tempo real exposta como Signal (cada item com seu `id`). */
export function liveQuery<T>(queryFn: () => Query | null): Signal<Live<WithId<T>[]>> {
  return connect<Query, WithId<T>[]>(
    queryFn,
    (a, b) => a === b,
    (query, next) =>
      onSnapshot(
        query,
        (snap) => next({ state: 'ready', data: snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })) }),
        (error) => next({ state: 'error', error }),
      ),
  );
}
