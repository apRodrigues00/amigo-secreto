import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { IDLE, type Live } from '../../core/data/live';
import { burstWith, preloadConfetti, prefersReducedMotion, sparkleWith, type ConfettiFire } from '../../core/ui/celebrate';
import { Chime } from '../../core/ui/sound.service';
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

/** Resposta amigável que o treino mostra dentro da moldura. */
export type PracticeFeedback = 'code-ok' | 'confirmed' | 'rejected';

/**
 * `InviteFlow` de treino: alimenta as telas REAIS do participante com os
 * personagens acima e deixa a pessoa tocar em tudo. Fica 100% em memória:
 * não fala com o Firestore, não usa o armazenamento do aparelho e não navega.
 * Cada passo (e cada "Reiniciar exemplo") ganha uma instância nova e limpa.
 */
@Injectable()
export class TutorialMockStore extends InviteFlow {
  private readonly scene = signal<Exclude<TutorialStepId, 'code'>>('confirm');
  private readonly setup = computed(() => SCENES[this.scene()]);
  /** Rodada que a pessoa "já viu" no treino (abrir o presente muda só aqui). */
  private readonly viewed = signal(0);

  /** O que acabou de ser treinado (código certo, "Sim, sou eu", "Não sou eu"). */
  readonly feedback = signal<PracticeFeedback | null>(null);
  /** Abriu o presente no treino (passos 4 e 6) e chegou ao resultado. */
  readonly practicedReveal = computed(
    () => (this.scene() === 'ready' || this.scene() === 'redrawn') && this.screen() === 'result',
  );

  readonly event = computed<Live<EventDoc>>(() => {
    const { status, round } = this.setup();
    return ready({ ...BASE_EVENT, status, round });
  });
  readonly invite = computed<Live<Pick<InviteDoc, 'viewedRound'>>>(() => ready({ viewedRound: this.viewed() }));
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

  /** Monta a tela do passo pedido (no passo 5 o resultado já aparece revelado). */
  show(step: Exclude<TutorialStepId, 'code'>): void {
    this.scene.set(step);
    this.viewed.set(SCENES[step].viewed);
    this.feedback.set(null);
    this.token.set('exemplo-do-tutorial');
    this.confirmed.set(step !== 'confirm');
    this.revealing.set(false);
    this.justRevealed.set(step === 'result');
    this.ackRound.set(null);
  }

  // "É você?": no treino só responde com carinho; a tela real não muda.
  override confirmIdentity(): void {
    this.feedback.set('confirmed');
  }

  override rejectIdentity(): void {
    this.feedback.set('rejected');
  }

  // Ganchos do InviteFlow: nada é lembrado, gravado ou navegado.
  protected wasConfirmed(): boolean {
    return false;
  }
  protected rememberIdentity(): void {}
  protected forgetIdentity(): void {}
  protected afterRejected(): void {}
  /** "Já sorteou" só nesta memória: é o que leva o treino até o resultado. */
  protected async recordViewed(_token: string, round: number): Promise<void> {
    this.viewed.set(round);
  }
  goHome(): void {}
  retry(): void {}
}

/** Som do treino: desligado por padrão; ligar vale só aqui, sem ler/gravar no aparelho. */
@Injectable()
export class PracticeSound {
  private readonly on = signal(false);
  readonly enabled = this.on.asReadonly();
  private readonly chime = new Chime();

  toggle(): void {
    this.on.update((v) => !v);
    if (this.on()) this.chime.play(0.5);
  }
  unlock(): void {
    if (this.on()) this.chime.unlock();
  }
  playChime(volume = 0.7): void {
    if (this.on()) this.chime.play(volume);
  }
}

/**
 * Confete do treino: desenha num canvas DENTRO do tutorial (o <dialog> modal fica
 * na camada do topo, então um canvas fora dele ficaria escondido atrás).
 * Só comemora depois de a pessoa abrir o presente; respeita "reduzir movimento".
 */
@Injectable()
export class PracticeCelebration {
  private host: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private fire: (ConfettiFire & { reset(): void }) | null = null;
  private armed = false;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.fire?.reset();
      this.canvas?.remove();
    });
  }

  /** Onde a prévia está (o canvas vai para o <dialog> mais próximo). */
  attachTo(host: HTMLElement): void {
    this.host = host;
  }

  preload(): void {
    if (!prefersReducedMotion()) void preloadConfetti();
  }

  burst(): void {
    this.armed = true;
    void this.run(burstWith);
  }

  sparkle(): void {
    if (!this.armed) return; // no passo 5 o resultado já começa aberto: sem festa do nada
    this.armed = false;
    void this.run(sparkleWith);
  }

  private async run(effect: (fire: ConfettiFire) => void): Promise<void> {
    if (prefersReducedMotion()) return;
    const confetti = await preloadConfetti();
    if (this.destroyed) return;
    if (!this.fire) {
      const canvas = document.createElement('canvas');
      canvas.className = 'practice-confetti';
      canvas.setAttribute('aria-hidden', 'true');
      (this.host?.closest('dialog') ?? document.body).append(canvas);
      this.canvas = canvas;
      this.fire = confetti.create(canvas, { resize: true, disableForReducedMotion: true }) as ConfettiFire & { reset(): void };
    }
    effect(this.fire);
  }
}
