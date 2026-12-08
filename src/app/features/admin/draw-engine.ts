import { doc, serverTimestamp, writeBatch, type Firestore } from 'firebase/firestore';
import { MIN_PARTICIPANTS } from '../../core/models';
import { sattoloCycle } from '../../core/utils/sattolo';

/**
 * ⚠️ BLINDAGEM CONTRA SPOILERS — único ponto do painel que toca em `draws`.
 *
 * Os pares existem SOMENTE nas variáveis locais desta função: são gerados
 * (Sattolo, ciclo único), colocados direto no writeBatch e descartados.
 * Nunca são retornados, guardados em signal/serviço, logados no console nem
 * lidos de volta (as regras recusam leitura de `draws` para o admin logado).
 *
 * Grava atomicamente: nova rodada no evento (status 'active') + um par por convite.
 * Retorna apenas o número da nova rodada.
 */
export async function commitNewRound(
  db: Firestore,
  participantIds: readonly string[],
  tokenByParticipant: ReadonlyMap<string, string>,
  currentRound: number,
): Promise<number> {
  if (participantIds.length < MIN_PARTICIPANTS) {
    throw new Error(`O sorteio precisa de pelo menos ${MIN_PARTICIPANTS} participantes.`);
  }
  if (participantIds.length > 450) {
    throw new Error('Participantes demais para um único sorteio.');
  }
  const tokens = participantIds.map((id) => tokenByParticipant.get(id));
  if (tokens.some((t) => !t)) {
    throw new Error('Há participante sem convite. Recarregue a página e tente de novo.');
  }

  const newRound = currentRound + 1;
  const batch = writeBatch(db);
  batch.update(doc(db, 'event', 'current'), { status: 'active', round: newRound, updatedAt: serverTimestamp() });

  const cycle = sattoloCycle(participantIds.length);
  for (let i = 0; i < participantIds.length; i++) {
    batch.set(doc(db, 'draws', tokens[i] as string), { receiverId: participantIds[cycle[i]], round: newRound });
  }

  await batch.commit();
  return newRound;
}
