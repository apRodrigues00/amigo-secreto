import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { Celebration, prefersReducedMotion, wait } from '../../core/ui/celebrate';
import { SoundService } from '../../core/ui/sound.service';
import { firstName } from '../../core/utils/text';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { InviteFlow } from './invite-flow';
import { SoundToggle } from './sound-toggle';

type Phase = 'idle' | 'shaking' | 'opening';

/**
 * Caixa de presente: pulsa parada; UM toque → chacoalha → tampa voa →
 * clarão dourado + confetes → resultado. Tudo automático depois do toque.
 */
@Component({
  selector: 'app-gift-reveal',
  imports: [Icon, SoundToggle, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen items-center text-center">
      @if (phase() === 'idle') {
        <h1 class="screen-title" appFocusOnInit>Chegou a hora{{ name() ? ', ' + name() : '' }}!</h1>
        <p class="screen-lead">Toque no presente para descobrir quem você tirou.</p>
      } @else {
        <p class="screen-title" role="status">{{ phase() === 'shaking' ? 'Abrindo…' : 'Surpresa!' }}</p>
      }

      <button
        type="button"
        class="giftbox"
        [class.is-idle]="phase() === 'idle'"
        [class.is-shaking]="phase() === 'shaking'"
        [class.is-open]="phase() === 'opening'"
        [disabled]="phase() !== 'idle'"
        (click)="open()"
      >
        <span class="giftbox-glow" aria-hidden="true"></span>
        <span class="giftbox-rays" aria-hidden="true"></span>
        <span class="giftbox-art" aria-hidden="true">
          <span class="giftbox-lid">
            <span class="giftbox-bow giftbox-bow-l"></span>
            <span class="giftbox-bow giftbox-bow-r"></span>
            <span class="giftbox-knot"></span>
          </span>
          <span class="giftbox-body"></span>
        </span>
        <span class="giftbox-sparkle s1" aria-hidden="true">✦</span>
        <span class="giftbox-sparkle s2" aria-hidden="true">✦</span>
        <span class="giftbox-sparkle s3" aria-hidden="true">✧</span>
        <span class="giftbox-sparkle s4" aria-hidden="true">✦</span>
        <span class="giftbox-label">Toque no presente</span>
      </button>

      @if (phase() === 'idle') {
        <button type="button" class="btn btn-primary btn-xl w-full" (click)="open()">
          <app-icon name="gift" />
          <span>Abrir meu Amigo Secreto</span>
        </button>
        <p class="text-tinta-suave">Dica: abra num lugar onde ninguém esteja espiando 😉</p>
        <app-sound-toggle />
      }
    </section>
  `,
})
export class GiftReveal {
  private readonly store = inject(InviteFlow);
  private readonly sound = inject(SoundService);
  private readonly celebration = inject(Celebration);
  protected readonly phase = signal<Phase>('idle');
  protected readonly name = () => firstName(this.store.meData()?.name ?? '');
  private destroyed = false;

  constructor() {
    this.celebration.preload();
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.store.cancelReveal();
    });
  }

  protected async open(): Promise<void> {
    if (this.phase() !== 'idle') return;
    this.sound.unlock();
    const reduced = prefersReducedMotion();
    void this.store.startReveal();

    this.phase.set('shaking');
    navigator.vibrate?.([40, 60, 40, 60, 80]);
    await wait(reduced ? 150 : 950);
    if (this.destroyed) return;

    this.phase.set('opening');
    this.sound.playChime();
    this.celebration.burst();
    await wait(reduced ? 250 : 1150);
    if (this.destroyed) return;

    this.store.finishReveal();
  }
}
