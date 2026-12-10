import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import type { TutorialStepId } from '../../core/ui/tutorial-context';
import { Icon } from '../../shared/ui/icon';
import { TutorialPreview } from './tutorial-preview';
import { TUTORIAL_STEPS, TUTORIAL_TOTAL, nextIndex, prevIndex, stepIndex } from './tutorial-steps';

/**
 * Tutorial "Como usar": modal por cima da tela atual (sem trocar de rota).
 * Abre no passo da tela em que a pessoa está, permite navegar pelos 6 passos
 * e mostra cada tela real com personagens fictícios, só como ilustração.
 */
@Component({
  selector: 'app-tutorial',
  imports: [Icon, TutorialPreview],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="tutorial"
      aria-labelledby="tutorial-titulo"
      aria-describedby="tutorial-texto"
      (cancel)="$event.preventDefault(); finish()"
      (close)="closed.emit()"
    >
      <header class="tutorial-head">
        <div class="tutorial-head-row">
          <div class="flex flex-col gap-1 min-w-0">
            <p class="tutorial-kicker"><app-icon name="help" [size]="18" /><span>Como usar</span></p>
            <p class="tutorial-progress">Passo {{ index() + 1 }} de {{ total }}</p>
          </div>
          <button type="button" class="btn btn-ghost tutorial-close" (click)="finish()">
            <app-icon name="x" />
            <span>Fechar</span>
          </button>
        </div>
        <div class="tutorial-track">
          <ol class="tutorial-dots" aria-hidden="true">
            @for (s of steps; track s.id; let i = $index) {
              <li [class.is-done]="i < index()" [class.is-active]="i === index()" [class.is-here]="s.id === here()"></li>
            }
          </ol>
          @if (isHere()) {
            <span class="tutorial-here"><span aria-hidden="true">📍</span> Você está aqui</span>
          }
        </div>
      </header>

      <div #body class="tutorial-body">
        <h2 id="tutorial-titulo" class="tutorial-title">{{ step().title }}</h2>
        <p id="tutorial-texto" class="tutorial-text">{{ step().text }}</p>
        <figure class="tutorial-frame">
          <figcaption class="tutorial-frame-label">EXEMPLO — Tela ilustrativa</figcaption>
          <div class="tutorial-frame-content pointer-events-none select-none" inert aria-hidden="true">
            @for (id of [step().id]; track id) {
              <app-tutorial-preview [step]="id" />
            }
          </div>
        </figure>
        <p class="sr-only" aria-live="polite">Passo {{ index() + 1 }} de {{ total }}: {{ step().title }}</p>
      </div>

      <footer class="tutorial-foot">
        <button type="button" class="btn btn-secondary" [disabled]="index() === 0" (click)="prev()">
          <app-icon name="arrowLeft" />
          <span>Anterior</span>
        </button>
        <button type="button" class="btn btn-primary" (click)="next()">
          @if (isLast()) {
            <app-icon name="check" class="max-sm:hidden" />
            <span>Entendi, voltar</span>
          } @else {
            <span>Próximo</span>
            <app-icon name="arrowRight" />
          }
        </button>
      </footer>
    </dialog>
  `,
})
export class Tutorial implements OnInit {
  /** Passo da tela em que a pessoa está (selo "Você está aqui"). */
  readonly here = input.required<TutorialStepId>();
  readonly closed = output<void>();

  protected readonly steps = TUTORIAL_STEPS;
  protected readonly total = TUTORIAL_TOTAL;
  protected readonly index = signal(0);
  protected readonly step = computed(() => TUTORIAL_STEPS[this.index()]);
  protected readonly isHere = computed(() => this.step().id === this.here());
  protected readonly isLast = computed(() => nextIndex(this.index()) === null);

  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');

  constructor() {
    // Trava a rolagem da página de fundo enquanto o tutorial está aberto.
    const root = document.documentElement;
    root.classList.add('scroll-locked');
    inject(DestroyRef).onDestroy(() => root.classList.remove('scroll-locked'));

    afterNextRender(() => {
      const el = this.dlg().nativeElement;
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    });
  }

  ngOnInit(): void {
    // Abre no passo atual; depois a navegação é livre (não pula sozinho se a tela mudar).
    this.index.set(stepIndex(this.here()));
  }

  protected next(): void {
    const target = nextIndex(this.index());
    if (target === null) this.finish();
    else this.go(target);
  }

  protected prev(): void {
    this.go(prevIndex(this.index()));
  }

  /** Fecha (botão Fechar, Esc ou "Entendi, voltar"). */
  protected finish(): void {
    const el = this.dlg().nativeElement;
    if (el.open && typeof el.close === 'function') el.close(); // dispara (close) → closed
    else this.closed.emit();
  }

  private go(target: number): void {
    this.index.set(target);
    this.body().nativeElement.scrollTop = 0;
  }
}
