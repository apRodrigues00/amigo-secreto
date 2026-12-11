import { Injectable, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { collection, doc, documentId, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { PARTICIPANT_DB } from '../../core/firebase/participant-firebase';
import { dataOf, liveDoc, liveQuery, reconnectLive } from '../../core/data/live';
import type { DrawDoc, EventDoc, InviteDoc, ParticipantDoc } from '../../core/models';
import { forget, isConfirmed, remember } from '../../core/ui/remembered-guest';
import { noticeAuthorIds, type ChatPerson } from '../../core/utils/notices';
import { byName } from '../../core/utils/text';
import { InviteFlow, type Profile } from './invite-flow';

/** Estado reativo (Signals + onSnapshot) do fluxo REAL do participante. Uma instância por página. */
@Injectable()
export class InviteStore extends InviteFlow {
  private readonly db = inject(PARTICIPANT_DB);
  private readonly router = inject(Router);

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

  /** "Quem vai participar": só é carregado na tela de espera. */
  private readonly listEveryone = computed(() => this.screen() === 'waiting');
  private readonly everyoneLive = liveQuery<ParticipantDoc>(() =>
    this.listEveryone() ? collection(this.db, 'participants') : null,
  );
  readonly everyone = computed(() => [...(dataOf(this.everyoneLive()) ?? [])].sort(byName));

  /**
   * Autores do mural. Na tela de espera a lista completa já está carregada;
   * na tela do resultado busca SÓ quem escreveu (`in` aceita até 30; o mural tem no máximo 15).
   */
  private readonly authorKey = computed(() => noticeAuthorIds(this.notices()).join('|'));
  private readonly authorsLive = liveQuery<ParticipantDoc>(() => {
    const key = this.authorKey();
    if (!key || this.screen() !== 'result') return null;
    return query(collection(this.db, 'participants'), where(documentId(), 'in', key.split('|').slice(0, 30)));
  });
  readonly noticeAuthors = computed<ReadonlyMap<string, ChatPerson>>(() => {
    const list = this.listEveryone() ? dataOf(this.everyoneLive()) : dataOf(this.authorsLive());
    return new Map((list ?? []).map((p) => [p.id, { name: p.name, photo: p.photo }]));
  });

  protected wasConfirmed(token: string): boolean {
    return isConfirmed(token);
  }

  protected rememberIdentity(token: string, me: Profile): void {
    const participantId = this.myId();
    if (participantId) remember({ token, participantId, name: me.name });
  }

  protected forgetIdentity(token: string): void {
    forget(token);
  }

  protected afterRejected(): void {
    void this.router.navigate(['/'], {
      state: { notice: 'Tudo bem! Digite o seu código abaixo, ou peça o seu link para quem está organizando.' },
    });
  }

  protected async recordViewed(token: string, round: number): Promise<void> {
    await updateDoc(doc(this.db, 'invites', token), { viewedRound: round, viewedAt: serverTimestamp() });
  }

  goHome(): void {
    void this.router.navigateByUrl('/');
  }

  /** Reinscreve os listeners em memória (sem recarregar a página). */
  retry(): void {
    reconnectLive();
  }
}
