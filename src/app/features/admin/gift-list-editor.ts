import { ChangeDetectionStrategy, Component, ElementRef, input, model, viewChildren } from '@angular/core';
import { MAX_GIFTS } from '../../core/models';
import { Icon } from '../../shared/ui/icon';

/**
 * Editor de lista de textos (um item por campo). O padrão é a lista de presentes;
 * os textos e limites são configuráveis para reaproveitar em outras listas (ex.: Avisos da festa).
 */
@Component({
  selector: 'app-gift-list-editor',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="flex flex-col gap-3">
      <legend class="field-label mb-3">{{ legend() }}</legend>
      <p class="text-tinta-suave text-base">{{ hint() }}</p>
      @for (item of items(); track $index; let i = $index) {
        <div class="flex flex-col sm:flex-row gap-2">
          <label class="sr-only" [for]="idPrefix() + '-' + i">{{ itemLabel() }} {{ i + 1 }}</label>
          <input
            #giftInput
            class="field flex-1"
            type="text"
            [attr.maxlength]="maxLength()"
            [id]="idPrefix() + '-' + i"
            [value]="item"
            [placeholder]="placeholder()"
            (input)="update(i, giftInput.value)"
            (keydown.enter)="$event.preventDefault(); add()"
          />
          <button type="button" class="btn btn-ghost sm:w-auto" (click)="remove(i)">
            <app-icon name="trash" />
            <span>Remover</span>
          </button>
        </div>
      }
      @if (items().length < max()) {
        <button type="button" class="btn btn-secondary" (click)="add()">
          <app-icon name="plus" />
          <span>{{ addLabel() }}</span>
        </button>
      } @else {
        <p class="text-tinta-suave">{{ limitLabel() }}</p>
      }
    </fieldset>
  `,
})
export class GiftListEditor {
  readonly items = model<string[]>([]);
  readonly legend = input('Lista de presentes');
  readonly hint = input('Ideias que ajudam quem tirar esta pessoa. Escreva uma por linha.');
  readonly placeholder = input('Ex.: Livro de receitas');
  readonly itemLabel = input('Presente');
  readonly addLabel = input('Adicionar presente');
  readonly idPrefix = input('presente');
  readonly max = input(MAX_GIFTS);
  readonly maxLength = input(120);
  readonly limitLabel = input(`Limite de ${MAX_GIFTS} presentes.`);
  private readonly inputs = viewChildren<ElementRef<HTMLInputElement>>('giftInput');

  protected update(index: number, value: string): void {
    this.items.update((list) => list.map((v, i) => (i === index ? value : v)));
  }

  protected add(): void {
    if (this.items().length >= this.max()) return;
    this.items.update((list) => [...list, '']);
    setTimeout(() => this.inputs().at(-1)?.nativeElement.focus());
  }

  protected remove(index: number): void {
    this.items.update((list) => list.filter((_, i) => i !== index));
  }
}
