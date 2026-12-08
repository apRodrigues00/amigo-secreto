import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import { Icon, type IconName } from './icon';

/** Diálogo nativo (<dialog>): foco preso, Esc fecha, acessível para leitores de tela. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dlg
      class="dialog"
      [attr.aria-labelledby]="'dlg-title-' + uid"
      (close)="open.set(false)"
      (click)="onBackdrop($event)"
    >
      <div class="p-6 sm:p-8 flex flex-col gap-5">
        <div class="flex items-start gap-3">
          <span class="dialog-badge" [class.dialog-badge-danger]="tone() === 'danger'">
            <app-icon [name]="icon()" [size]="30" />
          </span>
          <h2 class="font-display text-2xl sm:text-3xl leading-tight text-tinta pt-1" [id]="'dlg-title-' + uid">
            {{ heading() }}
          </h2>
        </div>
        <div class="text-lg text-tinta leading-relaxed flex flex-col gap-3">
          <ng-content />
        </div>
        <div class="flex flex-col-reverse sm:flex-row gap-3 pt-2">
          <button type="button" class="btn btn-secondary sm:flex-1" (click)="cancel()" [disabled]="busy()">
            <app-icon name="arrowLeft" />
            <span>{{ cancelLabel() }}</span>
          </button>
          <button
            type="button"
            class="btn sm:flex-1"
            [class.btn-danger]="tone() === 'danger'"
            [class.btn-primary]="tone() !== 'danger'"
            (click)="confirmed.emit()"
            [disabled]="busy()"
          >
            <app-icon [name]="confirmIcon()" />
            <span>{{ busy() ? 'Aguarde…' : confirmLabel() }}</span>
          </button>
        </div>
      </div>
    </dialog>
  `,
})
export class ConfirmDialog {
  private static nextId = 0;
  protected readonly uid = ConfirmDialog.nextId++;

  readonly open = model(false);
  readonly heading = input.required<string>();
  readonly confirmLabel = input('Sim, confirmar');
  readonly cancelLabel = input('Não, voltar');
  readonly tone = input<'danger' | 'primary'>('primary');
  readonly icon = input<IconName>('alert');
  readonly confirmIcon = input<IconName>('check');
  readonly busy = input(false);
  readonly confirmed = output<void>();

  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    effect(() => {
      const el = this.dlg().nativeElement;
      if (this.open() && !el.open) el.showModal();
      if (!this.open() && el.open) el.close();
    });
  }

  protected cancel(): void {
    this.open.set(false);
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dlg().nativeElement && !this.busy()) this.open.set(false);
  }
}
