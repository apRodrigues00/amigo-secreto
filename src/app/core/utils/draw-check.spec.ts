import {
  DRAW_CHECKS,
  connectionFailureReport,
  describeDrawReport,
  persistReasonOf,
  runValidatedDraw,
  validateCycle,
  type DrawReport,
} from './draw-check';
import { sattoloCycle } from './sattolo';

const NOW = () => 1_700_000_000_000;

/** Grava num "banco" de mentira e devolve a rodada 1. */
function fakePersist() {
  const calls: (readonly number[])[] = [];
  const persist = async (cycle: readonly number[]) => {
    calls.push(cycle);
    return 1;
  };
  return { calls, persist };
}

describe('validateCycle (regras matemáticas do sorteio)', () => {
  it('aprova um ciclo único válido', () => {
    expect(validateCycle([1, 2, 3, 0], 4)).toEqual({
      checks: { minParticipants: 'ok', noSelfDraw: 'ok', bijection: 'ok', singleCycle: 'ok' },
      failure: null,
    });
  });

  it('aprova 2.000 sorteios do Sattolo', () => {
    for (let run = 0; run < 2_000; run++) {
      const n = 3 + (run % 40);
      expect(validateCycle(sattoloCycle(n), n).failure).toBeNull();
    }
  });

  it('detecta auto-sorteio (ponto fixo)', () => {
    const v = validateCycle([0, 2, 1], 3);
    expect(v.checks.noSelfDraw).toBe('failed');
    expect(v.failure).toBe('self-draw');
  });

  it('detecta duplicidade (alguém tirado 2 vezes e alguém órfão)', () => {
    const v = validateCycle([1, 2, 1], 3);
    expect(v.checks.bijection).toBe('failed');
    expect(v.checks.singleCycle).toBe('skipped');
    expect(v.failure).toBe('not-bijection');
  });

  it('detecta participante faltando (sorteio mais curto ou índice fora do grupo)', () => {
    expect(validateCycle([1, 2, 0], 4).failure).toBe('not-bijection');
    expect(validateCycle([1, 2, 7, 0], 4).failure).toBe('not-bijection');
    expect(validateCycle([1, 2, 1.5, 0], 4).failure).toBe('not-bijection');
  });

  it('detecta subciclo A↔B (grupinhos fechados)', () => {
    const v = validateCycle([1, 0, 3, 2], 4);
    expect(v.checks).toEqual({ minParticipants: 'ok', noSelfDraw: 'ok', bijection: 'ok', singleCycle: 'failed' });
    expect(v.failure).toBe('subcycle');
  });

  it('detecta subciclo maior (A→B→C→A e D→E→D)', () => {
    expect(validateCycle([1, 2, 0, 4, 3], 5).failure).toBe('subcycle');
  });

  it('prioriza "tirou a si mesmo" quando há mais de um problema', () => {
    expect(validateCycle([0, 1, 2], 3).failure).toBe('self-draw');
  });
});

describe('runValidatedDraw (gera → valida → grava)', () => {
  it('sucesso: todas as verificações aprovadas e rodada gravada', async () => {
    const db = fakePersist();
    const report = await runValidatedDraw({ total: 5, generate: sattoloCycle, persist: db.persist, now: NOW });
    expect(report).toEqual<DrawReport>({
      ok: true,
      total: 5,
      round: 1,
      checks: { minParticipants: 'ok', noSelfDraw: 'ok', bijection: 'ok', singleCycle: 'ok', persisted: 'ok' },
      failure: null,
      persistReason: null,
      finishedAt: NOW(),
    });
    expect(db.calls).toHaveLength(1);
  });

  it.each([
    ['auto-sorteio', () => [0, 2, 3, 1], 'self-draw'],
    ['duplicidade', () => [1, 2, 3, 1], 'not-bijection'],
    ['participante faltando', () => [1, 2, 0], 'not-bijection'],
    ['subciclo A↔B', () => [1, 0, 3, 2], 'subcycle'],
  ] as const)('%s → aborta ANTES de gravar', async (_label, generate, failure) => {
    const db = fakePersist();
    const report = await runValidatedDraw({ total: 4, generate: () => [...generate()], persist: db.persist, now: NOW });
    expect(report.ok).toBe(false);
    expect(report.failure).toBe(failure);
    expect(report.round).toBeNull(); // a rodada não muda
    expect(report.checks.persisted).toBe('skipped');
    expect(db.calls).toHaveLength(0); // nada foi gravado
  });

  it('menos de 3 pessoas → nem sorteia', async () => {
    const db = fakePersist();
    const generate = vi.fn(sattoloCycle);
    const report = await runValidatedDraw({ total: 2, generate, persist: db.persist });
    expect(report.failure).toBe('min-participants');
    expect(report.checks.minParticipants).toBe('failed');
    expect(generate).not.toHaveBeenCalled();
    expect(db.calls).toHaveLength(0);
  });

  it('participante sem convite ou participantes demais → nem sorteia', async () => {
    const db = fakePersist();
    expect((await runValidatedDraw({ total: 4, blocker: 'missing-invite', generate: sattoloCycle, persist: db.persist })).failure).toBe('missing-invite');
    expect((await runValidatedDraw({ total: 451, generate: sattoloCycle, persist: db.persist })).failure).toBe('too-many');
    expect(db.calls).toHaveLength(0);
  });

  it('gerador com defeito (lança erro) → relatório de erro, sem gravar', async () => {
    const db = fakePersist();
    const report = await runValidatedDraw({
      total: 4,
      generate: () => {
        throw new Error('quebrou');
      },
      persist: db.persist,
    });
    expect(report.failure).toBe('generator');
    expect(db.calls).toHaveLength(0);
  });

  it('falha de gravação (writeBatch) → validação ok, gravação falhou, rodada não confirmada', async () => {
    const report = await runValidatedDraw({
      total: 4,
      generate: sattoloCycle,
      persist: () => Promise.reject(Object.assign(new Error('x'), { code: 'permission-denied' })),
      now: NOW,
    });
    expect(report.ok).toBe(false);
    expect(report.failure).toBe('persist');
    expect(report.persistReason).toBe('permission');
    expect(report.round).toBeNull();
    expect(report.checks).toEqual({
      minParticipants: 'ok',
      noSelfDraw: 'ok',
      bijection: 'ok',
      singleCycle: 'ok',
      persisted: 'failed',
    });
  });

  it('ZERO SPOILERS: o relatório só tem contagens e verificações, nunca IDs ou pares', async () => {
    const ids = ['id-ana-123', 'id-bia-456', 'id-caio-789', 'id-davi-000'];
    const tokens = ['tok-AAAAAAAAAAAAAAAAAAAA', 'tok-BBBBBBBBBBBBBBBBBBBB', 'tok-CCCCCCCCCCCCCCCCCCCC', 'tok-DDDDDDDDDDDDDDDDDDDD'];
    const written: Record<string, string> = {};
    const report = await runValidatedDraw({
      total: ids.length,
      generate: sattoloCycle,
      persist: async (cycle) => {
        cycle.forEach((r, i) => (written[tokens[i]] = ids[r]));
        return 7;
      },
    });
    expect(Object.keys(written)).toHaveLength(4); // os pares foram "gravados"…
    expect(Object.keys(report).sort()).toEqual(
      ['checks', 'failure', 'finishedAt', 'ok', 'persistReason', 'round', 'total'].sort(),
    );
    expect(Object.keys(report.checks)).toEqual([...DRAW_CHECKS]);
    const json = JSON.stringify(report);
    for (const secret of [...ids, ...tokens]) expect(json).not.toContain(secret); // …mas não aparecem no relatório
    expect(json).not.toMatch(/\[\s*\d+\s*,\s*\d+/); // nem a permutação em índices
  });
});

describe('mensagens e motivos (sem nomes)', () => {
  it('sucesso cita a quantidade de participantes', async () => {
    const report = await runValidatedDraw({ total: 6, generate: sattoloCycle, persist: async () => 2 });
    expect(describeDrawReport(report)).toBe(
      'Sorteio concluído sem erros! Todos os 6 participantes foram sorteados corretamente, ninguém tirou a si mesmo e o ciclo está fechado.',
    );
  });

  it('erro de validação explica o que falhou', async () => {
    const report = await runValidatedDraw({ total: 3, generate: () => [0, 2, 1], persist: async () => 1 });
    expect(describeDrawReport(report)).toBe(
      'Erro na validação: detectado participante tirando a si mesmo. O sorteio não foi salvo.',
    );
  });

  it('erro de gravação traz um motivo amigável', () => {
    const offline = connectionFailureReport(5, { code: 'unavailable' }, NOW);
    expect(offline.checks.persisted).toBe('failed');
    expect(describeDrawReport(offline)).toBe(
      'Erro ao salvar no banco de dados: sem conexão com a internet. Nada foi alterado. Tente novamente.',
    );
  });

  it('traduz códigos do Firestore', () => {
    expect(persistReasonOf({ code: 'permission-denied' })).toBe('permission');
    expect(persistReasonOf({ code: 'firestore/unavailable' })).toBe('offline');
    expect(persistReasonOf({ code: 'deadline-exceeded' })).toBe('offline');
    expect(persistReasonOf(new Error('???'))).toBe(navigator.onLine === false ? 'offline' : 'unknown');
  });
});
