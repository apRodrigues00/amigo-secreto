import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Fio de pisca-pisca: brilho pré-desenhado animando só `opacity`. */
@Component({
  selector: 'app-garland',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'garland', 'aria-hidden': 'true' },
  template: `
    <svg class="garland-wire" viewBox="0 0 400 24" preserveAspectRatio="none">
      <path d="M0 4 Q 25 22 50 6 T 100 6 T 150 6 T 200 6 T 250 6 T 300 6 T 350 6 T 400 6" />
    </svg>
    <div class="garland-bulbs">
      @for (b of bulbs(); track $index) {
        <span class="bulb" [class]="'bulb-' + b.color" [style.animation-delay.s]="b.delay"></span>
      }
    </div>
  `,
})
export class Garland {
  /** Quantidade de lâmpadas no fio. */
  readonly count = input(16);
  protected readonly bulbs = computed(() =>
    Array.from({ length: this.count() }, (_, i) => ({
      color: ['red', 'gold', 'green', 'white'][i % 4],
      delay: (i % 4) * 0.45 + (i % 3) * 0.2,
    })),
  );
}
