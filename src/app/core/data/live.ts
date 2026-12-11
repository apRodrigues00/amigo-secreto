import { computed, effect, signal, type Signal } from '@angular/core';
import { onSnapshot, type DocumentReference, type Query } from 'firebase/firestore';
import type { WithId } from '../models';

export type Live<T> =
  | { readonly state: 'idle' }
  /** `slow` = esperando o servidor há tempo demais (internet fraca ou sem sinal). */
  | { readonly state: 'loading'; readonly slow?: boolean }
  | { readonly state: 'missing' }
  | { readonly state: 'error'; readonly error: unknown }
  | { readonly state: 'ready'; readonly data: T };

export const IDLE: Live<never> = { state: 'idle' };
export const LOADING: Live<never> = { state: 'loading' };
export const SLOW: Live<never> = { state: 'loading', slow: true };
export const MISSING: Live<never> = { state: 'missing' };

export function dataOf<T>(live: Live<T>): T | null {
  return live.state === 'ready' ? live.data : null;
}

/** Ainda carregando E já faz tempo demais (mostra o aviso de internet fraca). */
export function isSlow(live: Live<unknown>): boolean {
  return live.state === 'loading' && live.slow === true;
}

/** Tempos da reconexão (exportados para os testes). */
export const LIVE_TIMING = {
  /** Sem resposta confirmada do servidor depois disso → "internet fraca". */
  slowAfterMs: 8000,
  /** Se o aparelho já diz que está sem internet, avisa bem antes. */
  offlineSlowAfterMs: 1500,
  /** Espera antes de cada nova tentativa após erro passageiro (backoff exponencial). */
  retryDelaysMs: [1000, 2000, 4000, 8000] as readonly number[],
  /** Variação aleatória somada a cada espera (evita todos reconectarem juntos). */
  jitterMs: 300,
};

/** Erros que costumam passar sozinhos (rede, servidor ocupado, cota momentânea). */
const TRANSIENT_CODES = new Set(['unavailable', 'deadline-exceeded', 'resource-exhausted', 'internal', 'aborted', 'unknown']);

export function isTransientError(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  return TRANSIENT_CODES.has(code.replace(/^firestore\//, ''));
}

/** Para onde um listener entrega o que recebeu. */
export interface LiveSink<T> {
  value(value: Live<T>): void;
  /** Ainda sem confirmação do servidor (ex.: "não existe" vindo só do cache). */
  pending(): void;
  error(error: unknown): void;
}

/** Começa a escutar `key`; devolve a função que para de escutar. */
export type LiveListen<K, T> = (key: K, sink: LiveSink<T>) => () => void;

// ------------------------------------------------------------------ sessão
const sessions = new Set<LiveSession<unknown, unknown>>();

/**
 * Reinscreve em memória (sem recarregar a página) todo listener que falhou,
 * está esperando para tentar de novo ou demorando demais. Botão "Tentar de novo".
 */
export function reconnectLive(): void {
  for (const session of [...sessions]) session.retryNow();
}

type Status = 'waiting' | 'live' | 'backoff' | 'failed' | 'stopped';

/**
 * Um listener vivo de UMA referência: trata cache sem confirmação,
 * internet fraca, erros passageiros (backoff + jitter) e recuperação
 * automática ao voltar a internet ou a aba ficar visível.
 * `stop()` cancela TUDO (listener, timers e eventos da janela).
 */
class LiveSession<K, T> {
  private status: Status = 'waiting';
  private last: Live<T> = LOADING;
  private attempts = 0;
  private generation = 0;
  private unsubscribe: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private slowTimer: ReturnType<typeof setTimeout> | null = null;
  private watching = false;

  constructor(
    private readonly key: K,
    private readonly listen: LiveListen<K, T>,
    private readonly emit: (value: Live<T>) => void,
  ) {
    sessions.add(this as LiveSession<unknown, unknown>);
    this.subscribe();
  }

  /** Nova tentativa já, zerando o contador (botão, internet voltou, aba visível). */
  retryNow(): void {
    if (this.status === 'stopped' || this.status === 'live') return;
    this.stopWatching();
    this.clearRetry();
    this.clearSlow();
    this.attempts = 0;
    this.drop();
    if (this.last.state !== 'ready') this.set(LOADING);
    this.subscribe();
  }

  stop(): void {
    this.status = 'stopped';
    this.drop();
    this.clearRetry();
    this.clearSlow();
    this.stopWatching();
    sessions.delete(this as LiveSession<unknown, unknown>);
  }

  private subscribe(): void {
    const generation = ++this.generation;
    const current = () => generation === this.generation && this.status !== 'stopped';
    this.status = 'waiting';
    if (this.last.state !== 'ready') this.startSlow();

    const unsubscribe = this.listen(this.key, {
      value: (value) => {
        if (!current()) return;
        this.status = 'live';
        this.attempts = 0;
        this.clearSlow();
        this.stopWatching();
        this.set(value);
      },
      pending: () => {
        if (!current()) return;
        this.status = 'waiting';
        if (this.last.state !== 'loading') this.set(LOADING);
        this.startSlow();
      },
      error: (error) => {
        if (current()) this.fail(error);
      },
    });

    // O listener pode ter falhado antes mesmo de devolver a função de parar.
    if (current()) this.unsubscribe = unsubscribe;
    else unsubscribe();
  }

  private fail(error: unknown): void {
    this.drop();
    const transient = isTransientError(error);
    const delays = LIVE_TIMING.retryDelaysMs;

    if (transient && this.attempts < delays.length) {
      // Discreto: continua "carregando" (ou com os últimos dados) e tenta de novo sozinho.
      const delay = delays[this.attempts] + Math.random() * LIVE_TIMING.jitterMs;
      this.attempts++;
      this.status = 'backoff';
      if (this.last.state !== 'ready' && this.last.state !== 'loading') this.set(LOADING);
      if (this.last.state !== 'ready') this.startSlow();
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.subscribe();
      }, delay);
      return;
    }

    this.status = 'failed';
    this.clearSlow();
    this.set({ state: 'error', error });
    // Erro definitivo (ex.: permissão) não se resolve sozinho; os passageiros, sim.
    if (transient) this.watchRecovery();
  }

  private set(value: Live<T>): void {
    this.last = value;
    this.emit(value);
  }

  /** Cancela o listener atual e ignora qualquer resposta atrasada dele. */
  private drop(): void {
    this.generation++;
    const unsubscribe = this.unsubscribe;
    this.unsubscribe = null;
    unsubscribe?.();
  }

  private startSlow(): void {
    if (this.slowTimer !== null || isSlow(this.last)) return;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    this.slowTimer = setTimeout(
      () => {
        this.slowTimer = null;
        // Só avisa se ainda não chegou nada confirmado (o listener continua vivo).
        if (this.status !== 'live' && this.status !== 'stopped' && this.last.state === 'loading') this.set(SLOW);
      },
      offline ? LIVE_TIMING.offlineSlowAfterMs : LIVE_TIMING.slowAfterMs,
    );
  }

  private clearSlow(): void {
    if (this.slowTimer !== null) clearTimeout(this.slowTimer);
    this.slowTimer = null;
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private readonly onOnline = () => this.retryNow();
  private readonly onVisible = () => {
    if (document.visibilityState === 'visible') this.retryNow();
  };

  private watchRecovery(): void {
    if (this.watching || typeof window === 'undefined') return;
    this.watching = true;
    window.addEventListener('online', this.onOnline);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  private stopWatching(): void {
    if (!this.watching) return;
    this.watching = false;
    window.removeEventListener('online', this.onOnline);
    document.removeEventListener('visibilitychange', this.onVisible);
  }
}

/**
 * Conecta uma fonte reativa a um listener em tempo real.
 * Garante que o valor exposto SEMPRE pertence à referência atual: quando a
 * referência muda, o valor vira 'loading' imediatamente (nunca mostra dados
 * da referência anterior, ex.: o amigo secreto da rodada antiga).
 * Quando a referência muda ou o dono é destruído, a sessão é encerrada por completo.
 */
export function liveSource<K, T>(
  keyFn: () => K | null,
  equal: (a: K | null, b: K | null) => boolean,
  listen: LiveListen<K, T>,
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
    const session = new LiveSession<K, T>(current, listen, (value) => raw.set({ key: current, value }));
    onCleanup(() => session.stop());
  });

  return computed(() => {
    const current = key();
    if (current === null) return IDLE;
    const { key: owner, value } = raw();
    return owner !== null && equal(owner, current) ? value : LOADING;
  });
}

/** O mínimo de um DocumentSnapshot que importa aqui. */
export interface DocSnapshotLike {
  exists(): boolean;
  data(): unknown;
  readonly metadata: { readonly fromCache: boolean };
}

/**
 * Traduz um snapshot de documento. "Não existe" vindo só do cache (internet
 * fraca, cache vazio) NÃO é verdade ainda: fica pendente até o servidor confirmar.
 */
export function readDocSnapshot<T>(snap: DocSnapshotLike): Live<T> | 'pending' {
  if (snap.exists()) return { state: 'ready', data: snap.data() as T };
  return snap.metadata.fromCache ? 'pending' : MISSING;
}

type DocSubscribe = (
  ref: DocumentReference,
  options: { includeMetadataChanges: boolean },
  next: (snap: DocSnapshotLike) => void,
  error: (error: unknown) => void,
) => () => void;

/**
 * Listener de documento. `includeMetadataChanges` faz o Firestore avisar de novo
 * quando o servidor confirma (fromCache true → false), mesmo sem mudar os dados.
 */
export function listenDoc<T>(subscribe: DocSubscribe = onSnapshot as unknown as DocSubscribe): LiveListen<DocumentReference, T> {
  return (ref, sink) =>
    subscribe(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        const result = readDocSnapshot<T>(snap);
        if (result === 'pending') sink.pending();
        else sink.value(result);
      },
      (error) => sink.error(error),
    );
}

/** Documento em tempo real exposto como Signal. `null` = não escutar ('idle'). */
export function liveDoc<T>(refFn: () => DocumentReference | null): Signal<Live<T>> {
  return liveSource<DocumentReference, T>(refFn, (a, b) => (a?.path ?? null) === (b?.path ?? null), listenDoc<T>());
}

/** Consulta em tempo real exposta como Signal (cada item com seu `id`). */
export function liveQuery<T>(queryFn: () => Query | null): Signal<Live<WithId<T>[]>> {
  return liveSource<Query, WithId<T>[]>(
    queryFn,
    (a, b) => a === b,
    (query, sink) =>
      onSnapshot(
        query,
        (snap) => sink.value({ state: 'ready', data: snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })) }),
        (error) => sink.error(error),
      ),
  );
}
