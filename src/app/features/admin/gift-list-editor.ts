import { ChangeDetectionStrategy, Component, ElementRef, model, viewChildren } from '@angular/core';
import { MAX_GIFTS } from '../../core/models';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-gift-list-editor',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="flex flex-col gap-3">
      <legend class="field-label mb-3">Lista de presentes</legend>
      <p class="text-tinta-suave text-base">Ideias que ajudam quem tirar esta pessoa. Escreva uma por linha.</p>
      @for (item of items(); track $index; let i = $index) {
        <div class="flex flex-col sm:flex-row gap-2">
          <label class="sr-only" [for]="'presente-' + i">Presente {{ i + 1 }}</label>
          <input
            #giftInput
            class="field flex-1"
            type="text"
            maxlength="120"
            [id]="'presente-' + i"
            [value]="item"
            placeholder="Ex.: Livro de receitas"
            (input)="update(i, giftInput.value)"
            (keydown.enter)="$event.preventDefault(); add()"
          />
          <button type="button" class="btn btn-ghost sm:w-auto" (click)="remove(i)">
            <app-icon name="trash" />
            <span>Remover</span>
          </button>
        </div>
      }
      @if (items().length < max) {
        <button type="button" class="btn btn-secondary" (click)="add()">
          <app-icon name="plus" />
          <span>Adicionar presente</span>
        </button>
      } @else {
        <p class="text-tinta-suave">Limite de {{ max }} presentes.</p>
      }
    </fieldset>
  `,
})
export class GiftListEditor {
  readonly items = model<string[]>([]);
  protected readonly max = MAX_GIFTS;
  private readonly inputs = viewChildren<ElementRef<HTMLInputElement>>('giftInput');

  protected update(index: number, value: string): void {
    this.items.update((list) => list.map((v, i) => (i === index ? value : v)));
  }

  protected add(): void {
    if (this.items().length >= this.max) return;
    this.items.update((list) => [...list, '']);
    setTimeout(() => this.inputs().at(-1)?.nativeElement.focus());
  }

  protected remove(index: number): void {
    this.items.update((list) => list.filter((_, i) => i !== index));
  }
}
