import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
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
 * e mostra cada tela real com personagens fictícios em "modo treino": dá para
 * tocar em tudo, mas o treino vive só na memória e some ao trocar de passo ou fechar.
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
        <p class="tutorial-try"><span aria-hidden="true">👉</span> <strong>Experimente:</strong> {{ step().tryIt }}</p>
        <figure class="tutorial-frame" aria-labelledby="tutorial-treino">
          <figcaption class="tutorial-frame-label">
            <span id="tutorial-treino" class="tutorial-frame-badge">
              <span class="tutorial-frame-kicker"><span aria-hidden="true">✋</span> MODO TREINO</span>
              <span class="tutorial-frame-note">Pode tocar e testar à vontade! Nada aqui altera o sorteio real.</span>
            </span>
            <button type="button" class="tutorial-frame-reset" (click)="restart()">
              <app-icon name="refresh" [size]="18" />
              <span>Reiniciar exemplo</span>
            </button>
          </figcaption>
          <div #frame class="tutorial-frame-content" tabindex="-1">
            @for (key of [frameKey()]; track key) {
              <app-tutorial-preview [step]="step().id" (restart)="restart(true)" />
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
  /** Trocar de passo ou reiniciar recria o exemplo do zero (estado de treino limpo). */
  private readonly resets = signal(0);
  protected readonly frameKey = computed(() => `${this.step().id}:${this.resets()}`);

  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('body');
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly injector = inject(Injector);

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

  /** "Reiniciar exemplo" / "Testar de novo": exemplo novo; o foco não se perde se o botão era do exemplo. */
  protected restart(fromInside = false): void {
    this.resets.update((n) => n + 1);
    if (fromInside) {
      afterNextRender(() => this.frame().nativeElement.focus({ preventScroll: true }), { injector: this.injector });
    }
  }

  private go(target: number): void {
    this.index.set(target);
    this.body().nativeElement.scrollTop = 0;
  }
}
