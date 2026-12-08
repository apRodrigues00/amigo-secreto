import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { initials } from '../../core/utils/text';

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block shrink-0' },
  template: `
    <span
      class="avatar"
      [class.avatar-ring]="ring()"
      [style.width.px]="size()"
      [style.height.px]="size()"
      [style.font-size.px]="size() * 0.36"
    >
      @if (photo(); as src) {
        <img [src]="src" [alt]="alt() ? 'Foto de ' + name() : ''" [width]="size()" [height]="size()" decoding="async" />
      } @else {
        <span aria-hidden="true">{{ letters() }}</span>
        @if (alt()) {
          <span class="sr-only">Sem foto de {{ name() }}</span>
        }
      }
    </span>
  `,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly photo = input<string | null | undefined>(null);
  readonly size = input(64);
  readonly ring = input(false);
  /** false quando o nome já aparece em texto ao lado (evita leitura duplicada). */
  readonly alt = input(true);
  protected readonly letters = computed(() => initials(this.name()));
}
