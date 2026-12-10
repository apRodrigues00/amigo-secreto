import { Injectable, computed, signal } from '@angular/core';
import { IDLE, type Live } from '../../core/data/live';
import type { DrawDoc, EventDoc, EventNotice, InviteDoc } from '../../core/models';
import type { TutorialStepId } from '../../core/ui/tutorial-context';
import type { ChatPerson } from '../../core/utils/notices';
import { InviteFlow, type Profile } from '../participant/invite-flow';

/**
 * 🎄 DADOS FICTÍCIOS DO TUTORIAL — personagens natalinos, nada de nomes da família.
 * Fotos são SVGs leves (data URI) com emoji; tudo fica só nesta memória.
 */
function emojiAvatar(emoji: string, background: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${background}"/><text x="32" y="45" font-size="36" text-anchor="middle">${emoji}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

interface CastMember extends Profile {
  id: string;
}

export const TUTORIAL_CODE = '1225';

export const TUTORIAL_CAST: readonly CastMember[] = [
  {
    id: 'papai-noel',
    name: 'Papai Noel',
    photo: emojiAvatar('🎅', '#fde8ea'),
    gifts: ['Óculos de leitura para a lista', 'Botas forradas'],
  },
  {
    id: 'mamae-noel',
    name: 'Mamãe Noel',
    photo: emojiAvatar('🤶', '#fdf3d6'),
    gifts: ['Avental bordado', 'Chá de canela'],
  },
  {
    id: 'rena-rodolfo',
    name: 'Rena Rodolfo',
    photo: emojiAvatar('🦌', '#e4f2e9'),
    gifts: ['Meias vermelhas quentinhas', 'Biscoitos de gengibre', 'Cachecol para voar no frio', 'Cenouras crocantes'],
  },
  { id: 'duende-nico', name: 'Duende Nico', photo: emojiAvatar('🧝', '#e4f2e9'), gifts: ['Gorro com guizo'] },
  { id: 'boneco-gelado', name: 'Boneco Gelado', photo: emojiAvatar('⛄', '#e8f1fb'), gifts: ['Cachecol listrado'] },
];

const [SANTA, , RUDOLPH] = TUTORIAL_CAST;

const NOTICES: EventNotice[] = [
  { id: 't1', text: 'Importante: chegar antes das renas decolarem 🛷', authorParticipantId: null },
  { id: 't2', text: 'Quem comer o último biscoito lava a louça! 🍪', authorParticipantId: 'mamae-noel' },
  { id: 't3', text: 'Pode deixar, eu levo o pisca-pisca do nariz 🔴', authorParticipantId: 'rena-rodolfo' },
];

const BASE_EVENT: EventDoc = {
  status: 'preparing',
  round: 0,
  title: 'Amigo Secreto do Polo Norte',
  partyDate: '24/12, às 19h',
  partyPlace: 'Fábrica de brinquedos',
  budget: 'R$ 50',
  notices: NOTICES,
};

const ready = <T>(data: T): Live<T> => ({ state: 'ready', data });

/** Situação de cada passo: status do evento, rodada e o que a pessoa já viu. */
const SCENES: Record<Exclude<TutorialStepId, 'code'>, { status: EventDoc['status']; round: number; viewed: number }> = {
  confirm: { status: 'preparing', round: 0, viewed: 0 },
  waiting: { status: 'preparing', round: 0, viewed: 0 },
  ready: { status: 'active', round: 1, viewed: 0 },
  result: { status: 'active', round: 1, viewed: 1 },
  redrawn: { status: 'active', round: 2, viewed: 1 },
};

/**
 * `InviteFlow` só de faz de conta: alimenta as telas REAIS do participante com os
 * personagens acima. Não fala com o Firestore, não usa o armazenamento do aparelho
 * e não navega — todos os ganchos são vazios.
 */
@Injectable()
export class TutorialMockStore extends InviteFlow {
  private readonly scene = signal<Exclude<TutorialStepId, 'code'>>('confirm');
  private readonly setup = computed(() => SCENES[this.scene()]);

  readonly event = computed<Live<EventDoc>>(() => {
    const { status, round } = this.setup();
    return ready({ ...BASE_EVENT, status, round });
  });
  readonly invite = computed<Live<Pick<InviteDoc, 'viewedRound'>>>(() => ready({ viewedRound: this.setup().viewed }));
  readonly me = signal<Live<Profile>>(ready(SANTA)).asReadonly();
  readonly draw = computed<Live<DrawDoc>>(() => {
    const { status, round } = this.setup();
    return status === 'active' ? ready({ receiverId: RUDOLPH.id, round }) : IDLE;
  });
  readonly receiver = computed<Live<Profile>>(() => (this.setup().status === 'active' ? ready(RUDOLPH) : IDLE));
  readonly everyone = computed(() =>
    this.scene() === 'waiting' ? [...TUTORIAL_CAST].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) : [],
  );
  readonly noticeAuthors = signal<ReadonlyMap<string, ChatPerson>>(
    new Map(TUTORIAL_CAST.map((p) => [p.id, { name: p.name, photo: p.photo }])),
  ).asReadonly();

  /** Monta a tela do passo pedido (o resultado já aparece revelado). */
  show(step: Exclude<TutorialStepId, 'code'>): void {
    this.scene.set(step);
    this.token.set('exemplo-do-tutorial');
    this.confirmed.set(step !== 'confirm');
    this.revealing.set(false);
    this.justRevealed.set(step === 'result');
    this.ackRound.set(null);
  }

  // Ganchos do InviteFlow: nada é lembrado, gravado ou navegado.
  protected wasConfirmed(): boolean {
    return false;
  }
  protected rememberIdentity(): void {}
  protected forgetIdentity(): void {}
  protected afterRejected(): void {}
  protected async recordViewed(): Promise<void> {}
  goHome(): void {}
  retry(): void {}
}

/** Som da prévia: sempre desligado e sem ler/gravar a preferência no aparelho. */
@Injectable()
export class SilentSound {
  readonly enabled = signal(false).asReadonly();
  toggle(): void {}
  unlock(): void {}
  playChime(): void {}
}

/** Comemoração da prévia: nada de confete na tela inteira. */
@Injectable()
export class SilentCelebration {
  preload(): void {}
  burst(): void {}
  sparkle(): void {}
}
