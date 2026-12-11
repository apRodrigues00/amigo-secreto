import { EnvironmentInjector, createEnvironmentInjector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { DocumentReference } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LIVE_TIMING,
  isTransientError,
  listenDoc,
  liveSource,
  readDocSnapshot,
  reconnectLive,
  type DocSnapshotLike,
  type LiveListen,
  type LiveSink,
} from './live';

type Doc = { n: number };

const snap = (exists: boolean, fromCache: boolean, data: Doc = { n: 1 }): DocSnapshotLike => ({
  exists: () => exists,
  data: () => data,
  metadata: { fromCache },
});
const firestoreError = (code: string) => Object.assign(new Error(code), { code });

/** Listener de mentira: guarda cada inscrição para o teste responder por ela. */
function fakeListen() {
  const subs: { key: string; sink: LiveSink<Doc>; stop: ReturnType<typeof vi.fn> }[] = [];
  const listen: LiveListen<string, Doc> = (key, sink) => {
    const stop = vi.fn();
    subs.push({ key, sink, stop });
    return stop;
  };
  return { listen, subs, last: () => subs[subs.length - 1] };
}

function setup(initialKey: string | null = 'convite') {
  const key = signal<string | null>(initialKey);
  const fake = fakeListen();
  const injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
  const live = runInInjectionContext(injector, () => liveSource<string, Doc>(() => key(), (a, b) => a === b, fake.listen));
  TestBed.tick();
  return { key, live, injector, ...fake };
}

describe('readDocSnapshot (cache x servidor)', () => {
  it('existe → pronto; não existe SÓ no cache → pendente; servidor confirmou → não existe', () => {
    expect(readDocSnapshot<Doc>(snap(true, true))).toEqual({ state: 'ready', data: { n: 1 } });
    expect(readDocSnapshot<Doc>(snap(false, true))).toBe('pending');
    expect(readDocSnapshot<Doc>(snap(false, false))).toEqual({ state: 'missing' });
  });

  it('classifica erros passageiros e definitivos', () => {
    for (const code of ['unavailable', 'deadline-exceeded', 'resource-exhausted', 'internal', 'aborted', 'unknown']) {
      expect(isTransientError(firestoreError(code)), code).toBe(true);
    }
    expect(isTransientError(firestoreError('permission-denied'))).toBe(false);
    expect(isTransientError(firestoreError('invalid-argument'))).toBe(false);
    expect(isTransientError(new Error('sem código'))).toBe(false);
  });
});

describe('liveSource / liveDoc (tempo real resiliente)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0); // sem jitter: esperas exatas
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('liveDoc pede includeMetadataChanges e só diz "não existe" quando o servidor confirma', () => {
    let next: (s: DocSnapshotLike) => void = () => undefined;
    const subscribe = vi.fn((_ref: unknown, _opts: unknown, onNext: (s: DocSnapshotLike) => void) => {
      next = onNext;
      return vi.fn();
    });
    const ref = { path: 'invites/abc' } as DocumentReference;
    const injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const live = runInInjectionContext(injector, () =>
      liveSource<DocumentReference, Doc>(() => ref, (a, b) => a?.path === b?.path, listenDoc<Doc>(subscribe)),
    );
    TestBed.tick();
    expect(subscribe).toHaveBeenCalledWith(ref, { includeMetadataChanges: true }, expect.any(Function), expect.any(Function));

    next(snap(false, true)); // cache vazio, internet fraca
    expect(live()).toEqual({ state: 'loading' }); // nada de "Convite não encontrado"

    next(snap(false, false)); // servidor confirmou
    expect(live()).toEqual({ state: 'missing' });
    injector.destroy();
  });

  it('demora demais sem confirmação → aviso de internet fraca, SEM derrubar o listener', () => {
    const t = setup();
    t.last().sink.pending();
    vi.advanceTimersByTime(LIVE_TIMING.slowAfterMs - 1);
    expect(t.live()).toEqual({ state: 'loading' });
    vi.advanceTimersByTime(1);
    expect(t.live()).toEqual({ state: 'loading', slow: true });
    expect(t.last().stop).not.toHaveBeenCalled();
    expect(t.subs).toHaveLength(1);

    t.last().sink.value({ state: 'ready', data: { n: 7 } }); // a internet voltou
    expect(t.live()).toEqual({ state: 'ready', data: { n: 7 } });
    t.injector.destroy();
  });

  it('aparelho já sem internet → avisa bem antes', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const t = setup();
    vi.advanceTimersByTime(LIVE_TIMING.offlineSlowAfterMs);
    expect(t.live()).toEqual({ state: 'loading', slow: true });
    t.injector.destroy();
  });

  it('erro passageiro: tenta de novo com backoff exponencial e se recupera sem mostrar erro', () => {
    const t = setup();
    t.last().sink.error(firestoreError('unavailable'));
    expect(t.live().state).toBe('loading');
    expect(t.subs[0].stop).toHaveBeenCalled();

    vi.advanceTimersByTime(999);
    expect(t.subs).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(t.subs).toHaveLength(2); // 1s

    t.last().sink.error(firestoreError('deadline-exceeded'));
    vi.advanceTimersByTime(1999);
    expect(t.subs).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(t.subs).toHaveLength(3); // 2s

    t.last().sink.value({ state: 'ready', data: { n: 2 } });
    expect(t.live()).toEqual({ state: 'ready', data: { n: 2 } });
    t.injector.destroy();
  });

  it('esgota as 4 tentativas (1s, 2s, 4s, 8s) e só então mostra o erro', () => {
    const t = setup();
    for (const delay of LIVE_TIMING.retryDelaysMs) {
      t.last().sink.error(firestoreError('unavailable'));
      expect(t.live().state).not.toBe('error');
      vi.advanceTimersByTime(delay);
    }
    expect(t.subs).toHaveLength(5);
    t.last().sink.error(firestoreError('unavailable'));
    expect(t.live().state).toBe('error');
    t.injector.destroy();
  });

  it('erro definitivo (permission-denied) vai direto para o erro, sem tentativas', () => {
    const t = setup();
    t.last().sink.error(firestoreError('permission-denied'));
    expect(t.live().state).toBe('error');
    vi.advanceTimersByTime(60_000);
    window.dispatchEvent(new Event('online'));
    expect(t.subs).toHaveLength(1);
    t.injector.destroy();
  });

  it('depois do erro, reconecta sozinho quando a internet volta ou a aba fica visível', () => {
    const t = setup();
    const exhaust = () => {
      for (const delay of LIVE_TIMING.retryDelaysMs) {
        t.last().sink.error(firestoreError('unavailable'));
        vi.advanceTimersByTime(delay);
      }
      t.last().sink.error(firestoreError('unavailable'));
      expect(t.live().state).toBe('error');
    };

    exhaust();
    const before = t.subs.length;
    window.dispatchEvent(new Event('online'));
    expect(t.subs).toHaveLength(before + 1);
    expect(t.live().state).toBe('loading');
    t.last().sink.value({ state: 'ready', data: { n: 3 } });
    expect(t.live()).toEqual({ state: 'ready', data: { n: 3 } });

    // Voltou a cair: agora recupera quando a pessoa volta para a aba
    exhaust();
    const count = t.subs.length;
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(t.subs).toHaveLength(count); // aba escondida: não tenta
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(t.subs).toHaveLength(count + 1);
    t.injector.destroy();
  });

  it('"Tentar de novo" (reconnectLive) reinscreve em memória, sem recarregar a página', () => {
    const t = setup();
    t.last().sink.error(firestoreError('permission-denied'));
    expect(t.live().state).toBe('error');

    reconnectLive();
    expect(t.subs).toHaveLength(2);
    expect(t.live().state).toBe('loading');
    t.last().sink.value({ state: 'ready', data: { n: 4 } });
    expect(t.live()).toEqual({ state: 'ready', data: { n: 4 } });

    reconnectLive(); // quem está funcionando não é mexido
    expect(t.subs).toHaveLength(2);
    t.injector.destroy();
  });

  it('limpeza: trocar de referência ou destruir cancela listener, timers e eventos da janela', () => {
    const t = setup();
    t.last().sink.error(firestoreError('unavailable')); // backoff agendado
    t.key.set('outro');
    TestBed.tick();
    expect(t.subs).toHaveLength(2);
    expect(t.last().key).toBe('outro');
    vi.advanceTimersByTime(60_000);
    expect(t.subs).toHaveLength(2); // a tentativa da referência antiga não aconteceu

    // erro esgotado → escutando "online"; destruir remove tudo
    for (const delay of LIVE_TIMING.retryDelaysMs) {
      t.last().sink.error(firestoreError('unavailable'));
      vi.advanceTimersByTime(delay);
    }
    t.last().sink.error(firestoreError('unavailable'));
    const active = t.last();
    t.injector.destroy();
    window.dispatchEvent(new Event('online'));
    reconnectLive();
    vi.advanceTimersByTime(60_000);
    expect(t.last()).toBe(active);

    // resposta atrasada de um listener já cancelado é ignorada
    const late = setup();
    late.key.set(null);
    TestBed.tick();
    expect(late.subs[0].stop).toHaveBeenCalled();
    late.subs[0].sink.value({ state: 'ready', data: { n: 9 } });
    expect(late.live()).toEqual({ state: 'idle' });
    late.injector.destroy();
  });
});
