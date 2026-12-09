import { doc, serverTimestamp, writeBatch, type Firestore } from 'firebase/firestore';
import { MAX_PARTICIPANTS, runValidatedDraw, type DrawReport } from '../../core/utils/draw-check';
import { sattoloCycle } from '../../core/utils/sattolo';

/**
 * ⚠️ BLINDAGEM CONTRA SPOILERS — único ponto do painel que toca em `draws`.
 *
 * Os pares existem SOMENTE nas variáveis locais desta função: são gerados
 * (Sattolo, ciclo único), VALIDADOS (sem auto-sorteio, bijeção, ciclo único),
 * colocados direto no writeBatch e descartados. Nunca são retornados,
 * guardados em signal/serviço, logados no console nem lidos de volta
 * (as regras recusam leitura de `draws` para o admin logado).
 *
 * Grava atomicamente: nova rodada no evento (status 'active') + um par por convite.
 * Se a validação falhar, NADA é gravado e a rodada não muda.
 * Retorna apenas o relatório agregado (contagens e verificações, sem IDs).
 */
export function commitNewRound(
  db: Firestore,
  participantIds: readonly string[],
  tokenByParticipant: ReadonlyMap<string, string>,
  currentRound: number,
  generate: (total: number) => number[] = sattoloCycle,
): Promise<DrawReport> {
  const tokens = participantIds.map((id) => tokenByParticipant.get(id));
  const missingInvite = tokens.some((t) => !t);

  return runValidatedDraw({
    total: participantIds.length,
    blocker: participantIds.length > MAX_PARTICIPANTS ? 'too-many' : missingInvite ? 'missing-invite' : null,
    generate,
    persist: async (cycle) => {
      const newRound = currentRound + 1;
      const batch = writeBatch(db);
      batch.update(doc(db, 'event', 'current'), { status: 'active', round: newRound, updatedAt: serverTimestamp() });
      for (let i = 0; i < participantIds.length; i++) {
        batch.set(doc(db, 'draws', tokens[i] as string), { receiverId: participantIds[cycle[i]], round: newRound });
      }
      await batch.commit();
      return newRound;
    },
  });
}
