import { Injectable, computed, inject, signal } from '@angular/core';
import { collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { PARTICIPANT_DB } from '../../core/firebase/participant-firebase';
import { dataOf, liveDoc, liveQuery } from '../../core/data/live';
import type { DrawDoc, EventDoc, InviteDoc, ParticipantDoc } from '../../core/models';
import { forget, isConfirmed, remember } from '../../core/ui/remembered-guest';
import { byName } from '../../core/utils/text';
import { computeScreen } from './invite-screen';

/** Estado reativo (Signals + onSnapshot) do fluxo do participante. Uma instância por página. */
@Injectable()
export class InviteStore {
  private readonly db = inject(PARTICIPANT_DB);

  /** undefined = ainda não recebeu o token da rota (mostra "carregando"). */
  readonly token = signal<string | null | undefined>(undefined);
  readonly confirmed = signal(false);
  readonly revealing = signal(false);
  /** true logo após a animação: o resultado aparece já visível. Ao voltar depois, começa escondido. */
  readonly justRevealed = signal(false);
  private readonly ackRound = signal<number | null>(null);

  readonly event = liveDoc<EventDoc>(() => doc(this.db, 'event', 'current'));
  readonly invite = liveDoc<InviteDoc>(() => {
    const token = this.token();
    return token ? doc(this.db, 'invites', token) : null;
  });

  private readonly myId = computed(() => dataOf(this.invite())?.participantId ?? null);
  readonly me = liveDoc<ParticipantDoc>(() => {
    const id = this.myId();
    return id ? doc(this.db, 'participants', id) : null;
  });

  readonly eventData = computed(() => dataOf(this.event()));
  private readonly isActive = computed(() => this.eventData()?.status === 'active');

  /** Só escuta o próprio par enquanto o sorteio está ativo (economiza leituras). */
  readonly draw = liveDoc<DrawDoc>(() => {
    const token = this.token();
    return token && this.isActive() ? doc(this.db, 'draws', token) : null;
  });

  private readonly receiverId = computed(() => {
    const draw = dataOf(this.draw());
    const event = this.eventData();
    return draw && event && draw.round === event.round ? draw.receiverId : null;
  });
  readonly receiver = liveDoc<ParticipantDoc>(() => {
    const id = this.receiverId();
    return id ? doc(this.db, 'participants', id) : null;
  });

  readonly view = computed(() =>
    this.token() === undefined
      ? ({ screen: 'loading', waitingReason: null } as const)
      : computeScreen({
      hasToken: !!this.token(),
      invite: this.invite(),
      me: this.me(),
      event: this.event(),
      draw: this.draw(),
      receiver: this.receiver(),
      confirmed: this.confirmed(),
      revealing: this.revealing(),
      ackRound: this.ackRound(),
        }),
  );
  readonly screen = computed(() => this.view().screen);

  readonly meData = computed(() => dataOf(this.me()));
  readonly receiverData = computed(() => dataOf(this.receiver()));

  /** "Quem vai participar": só é carregado na tela de espera. */
  private readonly listEveryone = computed(() => this.screen() === 'waiting');
  private readonly everyoneLive = liveQuery<ParticipantDoc>(() =>
    this.listEveryone() ? collection(this.db, 'participants') : null,
  );
  readonly everyone = computed(() => [...(dataOf(this.everyoneLive()) ?? [])].sort(byName));

  setToken(token: string | null): void {
    this.token.set(token);
    this.confirmed.set(!!token && isConfirmed(token));
    this.revealing.set(false);
    this.justRevealed.set(false);
  }

  confirmIdentity(): void {
    const token = this.token();
    const id = this.myId();
    const me = this.meData();
    if (!token || !id || !me) return;
    remember({ token, participantId: id, name: me.name });
    this.confirmed.set(true);
  }

  rejectIdentity(): void {
    const token = this.token();
    if (token) forget(token);
    this.confirmed.set(false);
  }

  ackRedraw(): void {
    this.ackRound.set(this.eventData()?.round ?? null);
  }

  /** Começa a revelação e registra "já sorteou" na rodada atual. */
  async startReveal(): Promise<void> {
    const token = this.token();
    const round = this.eventData()?.round;
    if (!token || !round) return;
    this.justRevealed.set(false);
    this.revealing.set(true);
    try {
      await updateDoc(doc(this.db, 'invites', token), { viewedRound: round, viewedAt: serverTimestamp() });
    } catch {
      // Ex.: o admin pausou no mesmo instante. A tela se ajusta sozinha pelo onSnapshot.
    }
  }

  finishReveal(): void {
    if (!this.revealing()) return;
    this.revealing.set(false);
    this.justRevealed.set(true);
  }

  cancelReveal(): void {
    this.revealing.set(false);
  }
}
