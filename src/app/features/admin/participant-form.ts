import { ChangeDetectionStrategy, Component, computed, inject, input, signal, effect } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../shared/ui/toast';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { AdminData } from './admin-data';
import { GiftListEditor } from './gift-list-editor';
import { PhotoPicker } from './photo-picker';

@Component({
  selector: 'app-participant-form',
  imports: [RouterLink, Icon, PhotoPicker, GiftListEditor, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen" animate.enter="screen-enter">
      <a routerLink="/admin" class="btn btn-ghost self-start">
        <app-icon name="arrowLeft" />
        <span>Voltar ao painel</span>
      </a>
      <h1 class="screen-title" appFocusOnInit>{{ isEdit() ? 'Editar participante' : 'Novo participante' }}</h1>

      @if (!isEdit() && data.event().status === 'active') {
        <p class="notice">
          O sorteio já está liberado. Ao adicionar alguém, ele ficará <strong>pausado</strong> até você refazer o
          sorteio para todos.
        </p>
      }

      @if (loadingExisting()) {
        <p class="screen-lead" role="status">Carregando…</p>
      } @else {
        <form class="card flex flex-col gap-8" (submit)="$event.preventDefault(); save()" novalidate>
          <div class="flex flex-col gap-2">
            <label for="nome" class="field-label">Nome</label>
            <input
              #nameInput
              id="nome"
              class="field"
              type="text"
              maxlength="60"
              autocomplete="off"
              [value]="name()"
              (input)="name.set(nameInput.value)"
              [attr.aria-invalid]="nameError() ? 'true' : null"
              aria-describedby="nome-erro"
            />
            <p id="nome-erro" class="field-error" role="alert">{{ nameError() }}</p>
          </div>

          <app-photo-picker [(photo)]="photo" [name]="name()" />
          <app-gift-list-editor [(items)]="gifts" />

          <p class="field-error" role="alert">{{ saveError() }}</p>
          <div class="flex flex-col-reverse sm:flex-row gap-3">
            <a routerLink="/admin" class="btn btn-secondary sm:flex-1">
              <app-icon name="x" />
              <span>Cancelar</span>
            </a>
            <button type="submit" class="btn btn-primary sm:flex-1" [disabled]="saving()">
              <app-icon name="check" />
              <span>{{ saving() ? 'Salvando…' : 'Salvar participante' }}</span>
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class ParticipantForm {
  /** da rota participante/:id (vazio = novo) */
  readonly id = input<string>('');
  protected readonly data = inject(AdminData);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly isEdit = computed(() => !!this.id());
  protected readonly loadingExisting = signal(false);
  protected readonly name = signal('');
  protected readonly photo = signal<string | null>(null);
  protected readonly gifts = signal<string[]>(['']);
  protected readonly nameError = signal('');
  protected readonly saveError = signal('');
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    this.loadingExisting.set(true);
    try {
      const p = await this.data.getParticipant(id);
      if (!p) {
        this.toast.show('Esse participante não existe mais.', 'error');
        await this.router.navigateByUrl('/admin');
        return;
      }
      this.name.set(p.name);
      this.photo.set(p.photo);
      this.gifts.set(p.gifts.length ? [...p.gifts] : ['']);
    } catch {
      this.saveError.set('Não conseguimos carregar. Verifique a internet.');
    } finally {
      this.loadingExisting.set(false);
    }
  }

  protected async save(): Promise<void> {
    if (this.saving()) return;
    const name = this.name().trim();
    this.nameError.set(name ? '' : 'Digite o nome da pessoa.');
    if (!name) return;
    this.saving.set(true);
    this.saveError.set('');
    try {
      const input = { name, photo: this.photo(), gifts: this.gifts() };
      if (this.isEdit()) {
        await this.data.updateParticipant(this.id(), input);
        this.toast.show(`${name} foi atualizado(a)!`);
      } else {
        await this.data.createParticipant(input);
        this.toast.show(`${name} foi adicionado(a)!`);
      }
      await this.router.navigateByUrl('/admin');
    } catch {
      this.saveError.set('Não foi possível salvar. Verifique a internet e tente de novo.');
    } finally {
      this.saving.set(false);
    }
  }
}
