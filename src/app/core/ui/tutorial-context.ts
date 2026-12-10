import { Injectable, computed, signal, type DestroyRef } from '@angular/core';
import type { InviteScreen } from '../../features/participant/invite-screen';

/** Os 6 passos do tutorial "Como usar", na ordem em que acontecem. */
export const TUTORIAL_STEP_IDS = ['code', 'confirm', 'waiting', 'ready', 'result', 'redrawn'] as const;
export type TutorialStepId = (typeof TUTORIAL_STEP_IDS)[number];

/** Em qual passo do tutorial cada tela do participante se encaixa. */
export function stepForScreen(screen: InviteScreen | 'home'): TutorialStepId {
  switch (screen) {
    case 'confirm':
      return 'confirm';
    case 'waiting':
      return 'waiting';
    case 'ready':
    case 'reveal':
      return 'ready';
    case 'result':
      return 'result';
    case 'redrawn':
      return 'redrawn';
    default:
      // tela inicial, carregando, convite não encontrado ou sem internet → entrar com o código
      return 'code';
  }
}

/**
 * Sabe em qual tela o participante está, para o tutorial abrir no passo certo
 * e mostrar o selo "Você está aqui". Sem fonte registrada (tela inicial) = 'code'.
 */
@Injectable({ providedIn: 'root' })
export class TutorialContext {
  private readonly source = signal<(() => TutorialStepId) | null>(null);
  readonly here = computed<TutorialStepId>(() => this.source()?.() ?? 'code');

  /** A tela atual informa seu passo enquanto existir. */
  track(step: () => TutorialStepId, destroyRef: Pick<DestroyRef, 'onDestroy'>): void {
    this.source.set(step);
    destroyRef.onDestroy(() => {
      if (this.source() === step) this.source.set(null);
    });
  }
}
