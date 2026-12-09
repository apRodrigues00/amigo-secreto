import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CHECK_LABELS, DRAW_CHECKS, describeDrawReport, type CheckState, type DrawReport } from '../../core/utils/draw-check';
import { Icon, type IconName } from './icon';

export type DrawKind = 'start' | 'redo';

const STATE_ICON: Readonly<Record<CheckState, IconName>> = { ok: 'check', failed: 'x', skipped: 'minus' };
const STATE_TEXT: Readonly<Record<CheckState, string>> = {
  ok: 'aprovado',
  failed: 'falhou',
  skipped: 'não verificado',
};

let nextId = 0;

/**
 * Cartão "Status do sorteio" — ZERO SPOILERS.
 * Recebe apenas o relatório agregado (contagens + verificações), nunca pares.
 */
@Component({
  selector: 'app-draw-status-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = report();
    <section
      class="draw-status"
      [class.draw-status-ok]="r.ok"
      [class.draw-status-error]="!r.ok"
      [attr.role]="r.ok ? 'status' : 'alert'"
      [attr.aria-labelledby]="titleId"
    >
      <div class="flex items-start gap-3">
        <span class="draw-status-icon" aria-hidden="true"><app-icon [name]="r.ok ? 'check' : 'alert'" [size]="28" /></span>
        <div class="flex flex-col gap-0.5 min-w-0">
          <h2 class="draw-status-title" [id]="titleId">{{ title() }}</h2>
          <p class="text-sm text-tinta-suave">{{ meta() }}</p>
        </div>
      </div>

      <p class="text-lg leading-snug">{{ message() }}</p>

      <ul class="draw-checklist" aria-label="Verificações do sorteio">
        @for (c of checks(); track c.key) {
          <li [attr.data-state]="c.state">
            <app-icon [name]="c.icon" [size]="20" />
            <span>{{ c.label }}</span>
            <span class="sr-only">: {{ c.stateText }}</span>
          </li>
        }
      </ul>

      <button type="button" class="btn btn-ghost self-start" (click)="dismissed.emit()">
        <app-icon name="x" />
        <span>Fechar status</span>
      </button>
    </section>
  `,
})
export class DrawStatusCard {
  readonly report = input.required<DrawReport>();
  readonly kind = input<DrawKind>('start');
  /** true no simulador: deixa claro que é um teste */
  readonly simulated = input(false);
  readonly dismissed = output<void>();

  protected readonly titleId = `draw-status-${++nextId}`;

  protected readonly title = computed(() => {
    const prefix = this.simulated() ? 'Simulação: ' : '';
    return prefix + (this.report().ok ? 'Sorteio validado e salvo' : 'O sorteio não foi salvo');
  });

  protected readonly message = computed(() => describeDrawReport(this.report()));

  protected readonly meta = computed(() => {
    const r = this.report();
    const when = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(
      r.finishedAt,
    );
    const parts = [this.kind() === 'redo' ? 'Refazer sorteio' : 'Iniciar sorteio', `às ${when}`];
    if (r.round !== null) parts.push(`rodada ${r.round}`);
    return parts.join(' · ');
  });

  protected readonly checks = computed(() =>
    DRAW_CHECKS.map((key) => {
      const state = this.report().checks[key];
      const label =
        this.simulated() && key === 'persisted' ? 'Guardado na memória da simulação (nada no banco)' : CHECK_LABELS[key];
      return { key, state, icon: STATE_ICON[state], stateText: STATE_TEXT[state], label };
    }),
  );
}
