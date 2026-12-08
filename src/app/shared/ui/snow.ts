import { ChangeDetectionStrategy, Component } from '@angular/core';

interface Flake {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
  glyph: boolean;
}

function makeFlakes(): Flake[] {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const count = cores <= 4 ? 16 : 26;
  return Array.from({ length: count }, (_, i) => {
    const duration = 9 + Math.random() * 10;
    return {
      left: (i / count) * 100 + Math.random() * (100 / count),
      size: 6 + Math.random() * 12,
      duration,
      delay: -Math.random() * duration, // começa já espalhada pela tela
      drift: -30 + Math.random() * 60,
      opacity: 0.55 + Math.random() * 0.45,
      glyph: i % 3 === 0,
    };
  });
}

/** Neve 100% CSS: só `transform` e `opacity` → roda na GPU, não trava a rolagem. */
@Component({
  selector: 'app-snow',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'snow', 'aria-hidden': 'true' },
  template: `
    @for (f of flakes; track $index) {
      <span
        class="flake"
        [class.flake-glyph]="f.glyph"
        [style.left.%]="f.left"
        [style.--size.px]="f.size"
        [style.--drift.px]="f.drift"
        [style.opacity]="f.opacity"
        [style.animation-duration.s]="f.duration"
        [style.animation-delay.s]="f.delay"
        >{{ f.glyph ? '❄' : '' }}</span
      >
    }
  `,
})
export class Snow {
  protected readonly flakes = makeFlakes();
}
