import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { initials } from '../../core/utils/text';

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0 align-middle' },
  template: `
    <span
      class="avatar"
      [class.avatar-ring]="ring()"
      [style.--av.px]="size()"
      [style.--av-sm.px]="sizeSm() ?? size()"
    >
      @if (photo(); as src) {
        <img [src]="src" [alt]="alt() ? 'Foto de ' + name() : ''" [width]="sizeSm() ?? size()" [height]="sizeSm() ?? size()" decoding="async" />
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
  /** Tamanho no celular (px). */
  readonly size = input(64);
  /** Tamanho a partir de 640px (tablet/notebook). Sem valor = igual ao do celular. */
  readonly sizeSm = input<number | undefined>(undefined);
  readonly ring = input(false);
  /** false quando o nome já aparece em texto ao lado (evita leitura duplicada). */
  readonly alt = input(true);
  protected readonly letters = computed(() => initials(this.name()));
}
