import type { Firestore } from 'firebase/firestore';
import { commitNewRound } from './draw-engine';

/**
 * Um "banco" que explode se for tocado: se a validação falhar, o motor real
 * precisa abortar ANTES de chamar writeBatch. Se tocasse no banco, o relatório
 * viria como falha de gravação ('persist') e não com a falha de validação.
 */
const untouchableDb = new Proxy(
  {},
  {
    get() {
      throw new Error('O banco foi tocado!');
    },
  },
) as Firestore;

const ids = ['a', 'b', 'c', 'd'];
const tokens = new Map(ids.map((id) => [id, `token-${id}-xxxxxxxxxxxxxxxx`]));

describe('commitNewRound (motor real do sorteio)', () => {
  it.each([
    ['auto-sorteio', [0, 2, 3, 1], 'self-draw'],
    ['duplicidade', [1, 2, 3, 1], 'not-bijection'],
    ['participante faltando', [1, 2, 0], 'not-bijection'],
    ['subciclo A↔B', [1, 0, 3, 2], 'subcycle'],
  ] as const)('%s → aborta sem gravar e sem mudar a rodada', async (_label, cycle, failure) => {
    const report = await commitNewRound(untouchableDb, ids, tokens, 3, () => [...cycle]);
    expect(report.ok).toBe(false);
    expect(report.failure).toBe(failure);
    expect(report.round).toBeNull();
    expect(report.checks.persisted).toBe('skipped');
  });

  it('participante sem convite → aborta sem gravar', async () => {
    const partial = new Map([...tokens].slice(0, 3));
    const report = await commitNewRound(untouchableDb, ids, partial, 0);
    expect(report.failure).toBe('missing-invite');
  });

  it('menos de 3 pessoas → aborta sem gravar', async () => {
    const report = await commitNewRound(untouchableDb, ['a', 'b'], tokens, 0);
    expect(report.failure).toBe('min-participants');
  });

  it('com validação aprovada, só então tenta gravar (e a falha de gravação é relatada)', async () => {
    const report = await commitNewRound(untouchableDb, ids, tokens, 0, () => [1, 2, 3, 0]);
    expect(report.failure).toBe('persist');
    expect(report.checks).toMatchObject({ noSelfDraw: 'ok', bijection: 'ok', singleCycle: 'ok', persisted: 'failed' });
  });
});
