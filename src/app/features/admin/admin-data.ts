import { Injectable, computed, inject } from '@angular/core';
import {
  collection,
  doc,
  getDoc,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { dataOf, liveDoc, liveQuery } from '../../core/data/live';
import {
  DEFAULT_EVENT,
  MIN_PARTICIPANTS,
  type EventDoc,
  type EventNotice,
  type InviteDoc,
  type ParticipantDoc,
  type WithId,
} from '../../core/models';
import { connectionFailureReport, type DrawReport } from '../../core/utils/draw-check';
import { prepareNoticesForSave } from '../../core/utils/notices';
import { generateShortCode, generateToken } from '../../core/utils/random';
import { AdminAuth } from './admin-auth';
import { ADMIN_DB } from './admin-firebase';
import { commitNewRound } from './draw-engine';

export type EventDetails = Pick<EventDoc, 'title' | 'partyDate' | 'partyPlace' | 'budget'> & {
  notices: readonly EventNotice[];
};

export interface ParticipantInput {
  name: string;
  photo: string | null;
  gifts: string[];
}

export interface ParticipantRow extends WithId<ParticipantDoc> {
  token: string | null;
  shortCode: string | null;
  /** já abriu o sorteio da rodada atual */
  viewed: boolean;
}

/**
 * Dados do painel. Lê APENAS `event`, `participants` e `invites`
 * — nenhuma dessas coleções contém quem tirou quem.
 */
@Injectable({ providedIn: 'root' })
export class AdminData {
  private readonly db = inject(ADMIN_DB);
  private readonly auth = inject(AdminAuth);

  private readonly enabled = computed(() => this.auth.isAdmin());

  readonly eventLive = liveDoc<EventDoc>(() => (this.enabled() ? doc(this.db, 'event', 'current') : null));
  private readonly participantsLive = liveQuery<ParticipantDoc>(() =>
    this.enabled() ? query(collection(this.db, 'participants'), orderBy('createdAt', 'asc')) : null,
  );
  private readonly invitesLive = liveQuery<InviteDoc>(() =>
    this.enabled() ? collection(this.db, 'invites') : null,
  );

  readonly loading = computed(
    () =>
      ['idle', 'loading'].includes(this.eventLive().state) ||
      ['idle', 'loading'].includes(this.participantsLive().state) ||
      ['idle', 'loading'].includes(this.invitesLive().state),
  );
  readonly failed = computed(
    () =>
      this.eventLive().state === 'error' ||
      this.participantsLive().state === 'error' ||
      this.invitesLive().state === 'error',
  );
  readonly eventMissing = computed(() => this.eventLive().state === 'missing');

  readonly event = computed<EventDoc>(() => dataOf(this.eventLive()) ?? DEFAULT_EVENT);

  private readonly inviteByParticipant = computed(() => {
    const map = new Map<string, WithId<InviteDoc>>();
    for (const inv of dataOf(this.invitesLive()) ?? []) map.set(inv.participantId, inv);
    return map;
  });

  readonly rows = computed<ParticipantRow[]>(() => {
    const round = this.event().round;
    const active = this.event().status !== 'preparing';
    return (dataOf(this.participantsLive()) ?? []).map((p) => {
      const inv = this.inviteByParticipant().get(p.id);
      return {
        ...p,
        token: inv?.id ?? null,
        shortCode: inv?.shortCode ?? null,
        viewed: active && !!inv && round > 0 && inv.viewedRound === round,
      };
    });
  });

  readonly total = computed(() => this.rows().length);
  readonly viewedCount = computed(() => this.rows().filter((r) => r.viewed).length);
  readonly canDraw = computed(() => this.total() >= MIN_PARTICIPANTS);

  // ------------------------------------------------------------------ evento
  async ensureEvent(): Promise<void> {
    const ref = doc(this.db, 'event', 'current');
    const snap = await getDoc(ref);
    if (!snap.exists()) await setDoc(ref, { ...DEFAULT_EVENT, updatedAt: serverTimestamp() });
  }

  async saveEventDetails(details: EventDetails): Promise<void> {
    await this.ensureEvent();
    await updateDoc(doc(this.db, 'event', 'current'), {
      title: details.title.trim() || DEFAULT_EVENT.title,
      partyDate: details.partyDate.trim(),
      partyPlace: details.partyPlace.trim(),
      budget: details.budget.trim(),
      // Só o ID do autor (nunca a foto): o documento fica leve e acompanha edições do perfil.
      notices: prepareNoticesForSave(details.notices),
      updatedAt: serverTimestamp(),
    });
  }

  // ----------------------------------------------------------- participantes
  async getParticipant(id: string): Promise<ParticipantDoc | null> {
    const snap = await getDoc(doc(this.db, 'participants', id));
    return snap.exists() ? (snap.data() as ParticipantDoc) : null;
  }

  /** Cria perfil + convite (token) + código curto. Com sorteio ativo → pausa. */
  async createParticipant(input: ParticipantInput): Promise<string> {
    await this.ensureEvent();
    const used = new Set(this.rows().map((r) => r.shortCode).filter((c): c is string => !!c));
    let lastError: unknown;
    for (let attempt = 0; attempt < 4; attempt++) {
      const participantRef = doc(collection(this.db, 'participants'));
      const token = generateToken();
      const shortCode = generateShortCode(used);
      const batch = writeBatch(this.db);
      batch.set(participantRef, { ...clean(input), createdAt: serverTimestamp() });
      batch.set(doc(this.db, 'invites', token), {
        participantId: participantRef.id,
        shortCode,
        viewedRound: 0,
        viewedAt: null,
      });
      batch.set(doc(this.db, 'codes', shortCode), { token });
      if (this.event().status === 'active') {
        batch.update(doc(this.db, 'event', 'current'), { status: 'paused', updatedAt: serverTimestamp() });
      }
      try {
        await batch.commit();
        return participantRef.id;
      } catch (error) {
        lastError = error;
        used.add(shortCode); // código já existia: tenta outro
      }
    }
    throw lastError;
  }

  async updateParticipant(id: string, input: ParticipantInput): Promise<void> {
    await updateDoc(doc(this.db, 'participants', id), { ...clean(input), updatedAt: serverTimestamp() });
  }

  /** Remove tudo da pessoa (perfil, convite, código e o par — sem ler o par). Com sorteio ativo → pausa. */
  async removeParticipant(row: ParticipantRow): Promise<void> {
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'participants', row.id));
    if (row.token) {
      batch.delete(doc(this.db, 'invites', row.token));
      batch.delete(doc(this.db, 'draws', row.token));
    }
    if (row.shortCode) batch.delete(doc(this.db, 'codes', row.shortCode));
    if (this.event().status === 'active') {
      batch.update(doc(this.db, 'event', 'current'), { status: 'paused', updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }

  // ------------------------------------------------------------------ sorteio
  /**
   * Inicia ou refaz o sorteio por completo (gera → valida → grava).
   * Retorna só o relatório agregado: contagens e verificações, nunca os pares.
   */
  async drawNewRound(): Promise<DrawReport> {
    const rows = this.rows();
    try {
      await this.ensureEvent();
    } catch (error) {
      return connectionFailureReport(rows.length, error);
    }
    const tokens = new Map<string, string>();
    for (const r of rows) if (r.token) tokens.set(r.id, r.token);
    return commitNewRound(
      this.db,
      rows.map((r) => r.id),
      tokens,
      this.event().round,
    );
  }
}

function clean(input: ParticipantInput): ParticipantInput {
  return {
    name: input.name.trim().replace(/\s+/g, ' ').slice(0, 60),
    photo: input.photo,
    gifts: input.gifts
      .map((g) => g.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 20),
  };
}
