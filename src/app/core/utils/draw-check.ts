import { MIN_PARTICIPANTS } from '../models';
import { isSingleCycle } from './sattolo';

/**
 * Validação de integridade do sorteio — ZERO SPOILERS.
 *
 * Trabalha só com ÍNDICES (posição 0..n-1), nunca com IDs, nomes ou tokens.
 * O relatório (`DrawReport`) contém apenas contagens, estados das verificações
 * e categorias genéricas de erro: pode ir para signals, tela e sessionStorage
 * sem revelar quem tirou quem.
 */

export const MAX_PARTICIPANTS = 450;

/** Verificações exibidas no checklist, nesta ordem. */
export const DRAW_CHECKS = ['minParticipants', 'noSelfDraw', 'bijection', 'singleCycle', 'persisted'] as const;
export type DrawCheck = (typeof DRAW_CHECKS)[number];

/** skipped = não chegou a ser verificado (uma etapa anterior falhou). */
export type CheckState = 'ok' | 'failed' | 'skipped';

export type DrawFailure =
  | 'min-participants'
  | 'too-many'
  | 'missing-invite'
  | 'self-draw'
  | 'not-bijection'
  | 'subcycle'
  | 'generator'
  | 'persist';

/** Motivo amigável de uma falha de gravação (derivado do código de erro do Firestore). */
export type PersistReason = 'permission' | 'offline' | 'unknown';

export interface DrawReport {
  readonly ok: boolean;
  /** quantas pessoas entraram no sorteio */
  readonly total: number;
  /** nova rodada gravada (só quando ok) */
  readonly round: number | null;
  readonly checks: Readonly<Record<DrawCheck, CheckState>>;
  readonly failure: DrawFailure | null;
  readonly persistReason: PersistReason | null;
  /** horário da execução (ms desde 1970) */
  readonly finishedAt: number;
}

/** Ordem de prioridade para escolher a falha principal. */
const FAILURE_OF: Readonly<Record<Exclude<DrawCheck, 'persisted'>, DrawFailure>> = {
  minParticipants: 'min-participants',
  noSelfDraw: 'self-draw',
  bijection: 'not-bijection',
  singleCycle: 'subcycle',
};

export interface CycleValidation {
  readonly checks: Readonly<Record<Exclude<DrawCheck, 'persisted'>, CheckState>>;
  readonly failure: DrawFailure | null;
}

const state = (ok: boolean): CheckState => (ok ? 'ok' : 'failed');

/**
 * Confere matematicamente um sorteio `p` (p[i] = índice de quem a pessoa i tirou):
 *  1. pelo menos 3 pessoas;
 *  2. ninguém tira a si mesmo;
 *  3. bijeção: todos tiram exatamente 1 e todos são tirados exatamente 1 vez;
 *  4. ciclo único fechado (sem grupos isolados, como A↔B).
 */
export function validateCycle(p: readonly number[], total: number): CycleValidation {
  const minParticipants = state(total >= MIN_PARTICIPANTS);

  const inRange = (v: number) => Number.isInteger(v) && v >= 0 && v < total;
  const bijectionOk = p.length === total && p.every(inRange) && new Set(p).size === total;
  const noSelfOk = p.every((v, i) => v !== i);

  const checks = {
    minParticipants,
    noSelfDraw: state(noSelfOk),
    bijection: state(bijectionOk),
    // ciclo só faz sentido sobre uma bijeção; se ela falhou, não dá para verificar
    singleCycle: bijectionOk ? state(isSingleCycle(p)) : ('skipped' as const),
  };
  const firstFailed = (Object.keys(FAILURE_OF) as (keyof typeof FAILURE_OF)[]).find((k) => checks[k] === 'failed');
  return { checks, failure: firstFailed ? FAILURE_OF[firstFailed] : null };
}

export interface ValidatedDrawOptions {
  /** quantas pessoas vão sortear */
  total: number;
  /** impedimento conhecido antes de sortear (ex.: participante sem convite) */
  blocker?: Extract<DrawFailure, 'too-many' | 'missing-invite'> | null;
  /** gera o sorteio em índices (padrão no app: Sattolo) */
  generate: (total: number) => number[];
  /**
   * Grava o sorteio já validado (writeBatch atômico no app real, memória no simulador)
   * e devolve o número da nova rodada. Só é chamado se TODAS as regras passarem.
   */
  persist: (cycle: readonly number[]) => Promise<number>;
  now?: () => number;
}

const SKIPPED_ALL: Record<DrawCheck, CheckState> = {
  minParticipants: 'skipped',
  noSelfDraw: 'skipped',
  bijection: 'skipped',
  singleCycle: 'skipped',
  persisted: 'skipped',
};

/**
 * Gera → valida → grava. Se qualquer regra falhar, ABORTA antes de gravar
 * (nada é escrito e a rodada não muda). Nunca lança: sempre devolve um relatório.
 */
export async function runValidatedDraw(options: ValidatedDrawOptions): Promise<DrawReport> {
  const { total, generate, persist, blocker = null, now = Date.now } = options;
  const report = (
    checks: Record<DrawCheck, CheckState>,
    failure: DrawFailure | null,
    round: number | null = null,
    persistReason: PersistReason | null = null,
  ): DrawReport => ({ ok: failure === null, total, round, checks, failure, persistReason, finishedAt: now() });

  if (total < MIN_PARTICIPANTS) {
    return report({ ...SKIPPED_ALL, minParticipants: 'failed' }, 'min-participants');
  }
  if (total > MAX_PARTICIPANTS) {
    return report({ ...SKIPPED_ALL, minParticipants: 'ok' }, 'too-many');
  }
  if (blocker) {
    return report({ ...SKIPPED_ALL, minParticipants: 'ok' }, blocker);
  }

  let cycle: number[];
  try {
    cycle = generate(total);
  } catch {
    return report({ ...SKIPPED_ALL, minParticipants: 'ok' }, 'generator');
  }

  const validation = validateCycle(cycle, total);
  if (validation.failure) {
    return report({ ...validation.checks, persisted: 'skipped' }, validation.failure);
  }

  try {
    const round = await persist(cycle);
    return report({ ...validation.checks, persisted: 'ok' }, null, round);
  } catch (error) {
    return report({ ...validation.checks, persisted: 'failed' }, 'persist', null, persistReasonOf(error));
  }
}

/** Relatório para quando o banco falha ANTES de sortear (ex.: não deu para preparar o evento). */
export function connectionFailureReport(total: number, error: unknown, now: () => number = Date.now): DrawReport {
  return {
    ok: false,
    total,
    round: null,
    checks: { ...SKIPPED_ALL, persisted: 'failed' },
    failure: 'persist',
    persistReason: persistReasonOf(error),
    finishedAt: now(),
  };
}

/** Traduz o código de erro do Firestore (ex.: 'permission-denied') num motivo amigável. */
export function persistReasonOf(error: unknown): PersistReason {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';
  if (code.endsWith('permission-denied') || code.endsWith('unauthenticated')) return 'permission';
  if (code.endsWith('unavailable') || code.endsWith('deadline-exceeded')) return 'offline';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  return 'unknown';
}

// ------------------------------------------------------------------ textos

export const CHECK_LABELS: Readonly<Record<DrawCheck, string>> = {
  minParticipants: `Pelo menos ${MIN_PARTICIPANTS} participantes`,
  noSelfDraw: 'Ninguém tirou a si mesmo',
  bijection: 'Todos tiram 1 pessoa e todos são tirados 1 vez',
  singleCycle: 'Ciclo único fechado (sem grupinhos isolados)',
  persisted: 'Gravado no banco de dados',
};

const PERSIST_REASON_TEXT: Readonly<Record<PersistReason, string>> = {
  permission: 'sem permissão (entre de novo com a conta do organizador)',
  offline: 'sem conexão com a internet',
  unknown: 'falha inesperada no servidor',
};

const FAILURE_TEXT: Readonly<Record<Exclude<DrawFailure, 'persist'>, string>> = {
  'min-participants': `Erro na validação: são necessárias pelo menos ${MIN_PARTICIPANTS} pessoas. O sorteio não foi salvo.`,
  'too-many': `Erro na validação: participantes demais para um único sorteio (máximo ${MAX_PARTICIPANTS}). O sorteio não foi salvo.`,
  'missing-invite':
    'Erro na validação: há participante sem convite. Recarregue a página e tente de novo. O sorteio não foi salvo.',
  'self-draw': 'Erro na validação: detectado participante tirando a si mesmo. O sorteio não foi salvo.',
  'not-bijection':
    'Erro na validação: alguém ficaria sem tirar ninguém ou seria tirado mais de uma vez. O sorteio não foi salvo.',
  subcycle:
    'Erro na validação: o sorteio formou grupinhos fechados separados (ex.: A tira B e B tira A). O sorteio não foi salvo.',
  generator: 'Erro inesperado ao gerar o sorteio. Nada foi salvo. Tente novamente.',
};

/** Frase principal do cartão de status (sem nomes, só contagens). */
export function describeDrawReport(report: DrawReport): string {
  if (report.ok) {
    return `Sorteio concluído sem erros! Todos os ${report.total} participantes foram sorteados corretamente, ninguém tirou a si mesmo e o ciclo está fechado.`;
  }
  if (report.failure === 'persist') {
    return `Erro ao salvar no banco de dados: ${PERSIST_REASON_TEXT[report.persistReason ?? 'unknown']}. Nada foi alterado. Tente novamente.`;
  }
  return FAILURE_TEXT[report.failure ?? 'generator'];
}
