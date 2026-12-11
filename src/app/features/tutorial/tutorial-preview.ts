import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
  type OnInit,
} from '@angular/core';
import { Celebration, wait } from '../../core/ui/celebrate';
import { SoundService } from '../../core/ui/sound.service';
import type { TutorialStepId } from '../../core/ui/tutorial-context';
import { ILLUSTRATION_MODE } from '../../shared/ui/illustration';
import { Icon } from '../../shared/ui/icon';
import { CodeForm, type CodeLookup } from '../participant/code-form';
import { InviteFlow } from '../participant/invite-flow';
import { InviteFlowView } from '../participant/invite-flow-view';
import { PracticeCelebration, PracticeSound, TUTORIAL_CODE, TutorialMockStore, type PracticeFeedback } from './tutorial-mock.store';

const FEEDBACK: Record<PracticeFeedback, { icon: string; title: string; text: string }> = {
  'code-ok': {
    icon: '🎉',
    title: 'Muito bem!',
    text: 'No sorteio de verdade, isso abriria a confirmação do seu nome.',
  },
  confirmed: {
    icon: '👍',
    title: 'Ótimo!',
    text: 'É assim que você confirma que o convite é seu. No sorteio de verdade, depois vem a tela de espera.',
  },
  rejected: {
    icon: '🤗',
    title: 'Tudo bem!',
    text: 'Se a foto e o nome não forem seus, toque em “Não sou eu”. No sorteio de verdade, você voltaria para digitar o seu código.',
  },
};

/**
 * Tela REAL do participante em modo treino, com os personagens fictícios.
 * A pessoa pode tocar em tudo: os providers daqui isolam o treino por completo
 * (store em memória, som e confete próprios, sem roubar o foco da página).
 */
@Component({
  selector: 'app-tutorial-preview',
  imports: [InviteFlowView, CodeForm, Icon],
  providers: [
    TutorialMockStore,
    PracticeCelebration,
    { provide: InviteFlow, useExisting: TutorialMockStore },
    { provide: SoundService, useClass: PracticeSound },
    { provide: Celebration, useExisting: PracticeCelebration },
    { provide: ILLUSTRATION_MODE, useValue: true },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (feedback(); as f) {
      <div #feedbackBox class="practice-feedback" role="status" tabindex="-1">
        <span class="practice-feedback-icon" aria-hidden="true">{{ f.icon }}</span>
        <p class="practice-feedback-title">{{ f.title }}</p>
        <p class="practice-feedback-text">{{ f.text }}</p>
        <button type="button" class="btn btn-secondary w-full" (click)="restart.emit()">
          <app-icon name="refresh" />
          <span>Testar de novo</span>
        </button>
      </div>
    } @else if (step() === 'code') {
      <section class="screen">
        <div class="text-center flex flex-col items-center gap-3">
          <div class="hero-star" aria-hidden="true">★</div>
          <p class="screen-title">Amigo Secreto de Natal</p>
        </div>
        <app-code-form [lookup]="practiceLookup" fieldId="codigo-exemplo" [hint]="hint">
          <button type="button" class="btn btn-ghost w-full" (click)="fillExample()">
            <app-icon name="edit" />
            <span>Preencher exemplo</span>
          </button>
        </app-code-form>
      </section>
    } @else {
      @if (store.practicedReveal()) {
        <div #feedbackBox class="practice-feedback is-inline" role="status" tabindex="-1">
          <p class="practice-feedback-title"><span aria-hidden="true">🎁</span> Você conseguiu!</p>
          <p class="practice-feedback-text">É assim que o seu Amigo Secreto aparece. Role para ver as sugestões de presente.</p>
          <button type="button" class="btn btn-secondary w-full" (click)="restart.emit()">
            <app-icon name="refresh" />
            <span>Fechar e testar de novo</span>
          </button>
        </div>
      }
      <app-invite-flow />
    }
  `,
})
export class TutorialPreview implements OnInit {
  readonly step = input.required<TutorialStepId>();
  /** Pede um exemplo novo e limpo ("Testar de novo"). */
  readonly restart = output<void>();

  protected readonly store = inject(TutorialMockStore);
  protected readonly hint = `Experimente digitar ${TUTORIAL_CODE}, o código do Papai Noel.`;
  protected readonly feedback = computed(() => {
    const f = this.store.feedback();
    return f ? FEEDBACK[f] : null;
  });

  private readonly codeForm = viewChild(CodeForm);
  private readonly feedbackBox = viewChild<ElementRef<HTMLElement>>('feedbackBox');

  /** "Procura" o código só aqui: o certo é o do exemplo; qualquer outro "não existe". */
  protected readonly practiceLookup: CodeLookup = async (code) => {
    await wait(400);
    if (code !== TUTORIAL_CODE) return false;
    this.store.feedback.set('code-ok');
    return true;
  };

  constructor() {
    inject(PracticeCelebration).attachTo(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    // O botão tocado some quando a resposta aparece: o foco vai para ela (teclado e leitor de tela).
    afterRenderEffect(() => this.feedbackBox()?.nativeElement.focus());
  }

  ngOnInit(): void {
    const step = this.step();
    if (step !== 'code') this.store.show(step);
  }

  protected fillExample(): void {
    this.codeForm()?.fill(TUTORIAL_CODE);
  }
}
