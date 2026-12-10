import { ChangeDetectionStrategy, Component, inject, input, type OnInit } from '@angular/core';
import { Celebration } from '../../core/ui/celebrate';
import { SoundService } from '../../core/ui/sound.service';
import type { TutorialStepId } from '../../core/ui/tutorial-context';
import { ILLUSTRATION_MODE } from '../../shared/ui/illustration';
import { CodeForm, type CodeLookup } from '../participant/code-form';
import { InviteFlow } from '../participant/invite-flow';
import { InviteFlowView } from '../participant/invite-flow-view';
import { SilentCelebration, SilentSound, TUTORIAL_CODE, TutorialMockStore } from './tutorial-mock.store';

/**
 * Tela REAL do participante alimentada pelos personagens fictícios.
 * Os providers daqui isolam tudo: store em memória, som mudo, sem confete e
 * modo ilustração (sem roubar o foco). Quem usa coloca dentro de um container `inert`.
 */
@Component({
  selector: 'app-tutorial-preview',
  imports: [InviteFlowView, CodeForm],
  providers: [
    TutorialMockStore,
    { provide: InviteFlow, useExisting: TutorialMockStore },
    { provide: SoundService, useClass: SilentSound },
    { provide: Celebration, useClass: SilentCelebration },
    { provide: ILLUSTRATION_MODE, useValue: true },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (step() === 'code') {
      <section class="screen">
        <div class="text-center flex flex-col items-center gap-3">
          <div class="hero-star" aria-hidden="true">★</div>
          <p class="screen-title">Amigo Secreto de Natal</p>
        </div>
        <app-code-form [lookup]="noLookup" fieldId="codigo-exemplo" [preset]="code" />
      </section>
    } @else {
      <app-invite-flow />
    }
  `,
})
export class TutorialPreview implements OnInit {
  readonly step = input.required<TutorialStepId>();
  private readonly store = inject(TutorialMockStore);
  protected readonly code = TUTORIAL_CODE;
  /** Nunca procura nada (a prévia é inerte de qualquer forma). */
  protected readonly noLookup: CodeLookup = async () => false;

  ngOnInit(): void {
    const step = this.step();
    if (step !== 'code') this.store.show(step);
  }
}
