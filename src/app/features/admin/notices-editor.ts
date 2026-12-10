import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model } from '@angular/core';
import { MAX_NOTICES, NOTICE_MAX_LENGTH, type EventNotice } from '../../core/models';
import { newNoticeId } from '../../core/utils/notices';
import { Avatar } from '../../shared/ui/avatar';
import { Icon } from '../../shared/ui/icon';

export interface NoticeAuthorOption {
  id: string;
  name: string;
  photo: string | null;
}

/**
 * Editor do mural (chat da família): cada mensagem tem "Quem está falando?",
 * o texto e botões para subir/descer/remover — dá para montar diálogos entre parentes.
 * Guarda só o ID do autor; nome e foto aparecem a partir de `participants`.
 */
@Component({
  selector: 'app-notices-editor',
  imports: [Avatar, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="flex flex-col gap-4">
      <legend class="field-label mb-1">Mural da festa 💬</legend>
      <p class="text-tinta-suave text-base">
        Recados e brincadeiras em formato de chat. Escolha quem está "falando" em cada mensagem e use Subir e Descer
        para montar diálogos.
      </p>
      @if (items().length) {
        <ol class="notice-edit-list">
          @for (item of items(); track item.id; let i = $index, first = $first, last = $last) {
            <li class="notice-edit">
              <p class="notice-edit-count">Mensagem {{ i + 1 }}</p>
              <div class="notice-edit-author">
                @if (personOf(item.authorParticipantId); as p) {
                  <app-avatar [name]="p.name" [photo]="p.photo" [size]="44" [alt]="false" />
                } @else {
                  <span class="notice-edit-santa" aria-hidden="true">🎅</span>
                }
                <div class="flex flex-col gap-1 flex-1 min-w-0">
                  <label class="notice-edit-label" [for]="'autor-' + item.id">Quem está falando?</label>
                  <select #author class="field" [id]="'autor-' + item.id" (change)="setAuthor(i, author.value)">
                    <option value="" [selected]="!item.authorParticipantId">Aviso geral (Organização / Papai Noel)</option>
                    @if (isOrphan(item.authorParticipantId)) {
                      <option [value]="item.authorParticipantId" selected>Pessoa removida (aparece como aviso geral)</option>
                    }
                    @for (p of people(); track p.id) {
                      <option [value]="p.id" [selected]="p.id === item.authorParticipantId">{{ p.name }}</option>
                    }
                  </select>
                </div>
              </div>
              <label class="sr-only" [for]="'mensagem-' + item.id">Texto da mensagem {{ i + 1 }}</label>
              <textarea
                #text
                class="field notice-edit-text"
                rows="2"
                [id]="'mensagem-' + item.id"
                [attr.maxlength]="maxLength"
                [value]="item.text"
                [placeholder]="
                  item.authorParticipantId ? 'Ex.: Eu pago a cerveja e lavo a louça!' : 'Ex.: Importante: banho devidamente tomado'
                "
                (input)="setText(i, text.value)"
              ></textarea>
              <div class="notice-edit-actions">
                <button type="button" class="btn btn-ghost" [id]="'subir-' + item.id" [disabled]="first" (click)="move(i, -1)">
                  <app-icon name="arrowUp" />
                  <span>Subir</span>
                </button>
                <button type="button" class="btn btn-ghost" [id]="'descer-' + item.id" [disabled]="last" (click)="move(i, 1)">
                  <app-icon name="arrowDown" />
                  <span>Descer</span>
                </button>
                <button type="button" class="btn btn-ghost-danger notice-edit-remove" (click)="remove(i)">
                  <app-icon name="trash" />
                  <span>Remover</span>
                </button>
              </div>
            </li>
          }
        </ol>
      }
      @if (items().length < max) {
        <button type="button" class="btn btn-secondary" (click)="add()">
          <app-icon name="plus" />
          <span>Adicionar mensagem</span>
        </button>
      } @else {
        <p class="text-tinta-suave">Limite de {{ max }} mensagens no mural.</p>
      }
    </fieldset>
  `,
})
export class NoticesEditor {
  readonly items = model<EventNotice[]>([]);
  /** Participantes em ordem alfabética. */
  readonly people = input<readonly NoticeAuthorOption[]>([]);
  /** false enquanto a lista de participantes ainda carrega (evita marcar autor como "removido"). */
  readonly peopleReady = input(true);
  protected readonly max = MAX_NOTICES;
  protected readonly maxLength = NOTICE_MAX_LENGTH;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly byId = computed(() => new Map(this.people().map((p) => [p.id, p])));

  protected personOf(id: string | null): NoticeAuthorOption | null {
    return id ? (this.byId().get(id) ?? null) : null;
  }

  protected isOrphan(id: string | null): boolean {
    return !!id && this.peopleReady() && !this.byId().has(id);
  }

  protected setAuthor(index: number, value: string): void {
    this.patch(index, { authorParticipantId: value || null });
  }

  protected setText(index: number, text: string): void {
    this.patch(index, { text });
  }

  protected add(): void {
    if (this.items().length >= this.max) return;
    const id = newNoticeId();
    this.items.update((list) => [...list, { id, text: '', authorParticipantId: null }]);
    this.focus(`autor-${id}`);
  }

  protected remove(index: number): void {
    this.items.update((list) => list.filter((_, i) => i !== index));
  }

  protected move(index: number, delta: -1 | 1): void {
    const list = [...this.items()];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.items.set(list);
    // Mantém o foco no botão da mesma mensagem (ou no outro, se chegou na ponta).
    const { id } = list[target];
    const atEdge = target === 0 || target === list.length - 1;
    const dir = delta < 0 ? 'subir' : 'descer';
    this.focus(atEdge ? `${dir === 'subir' ? 'descer' : 'subir'}-${id}` : `${dir}-${id}`);
  }

  private patch(index: number, change: Partial<EventNotice>): void {
    this.items.update((list) => list.map((n, i) => (i === index ? { ...n, ...change } : n)));
  }

  private focus(elementId: string): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>(`#${CSS.escape(elementId)}`)?.focus());
  }
}
