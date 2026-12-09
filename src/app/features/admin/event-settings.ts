import { ChangeDetectionStrategy, Component, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../shared/ui/toast';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { MAX_NOTICES, NOTICE_MAX_LENGTH } from '../../core/models';
import { AdminData } from './admin-data';
import { GiftListEditor } from './gift-list-editor';

@Component({
  selector: 'app-event-settings',
  imports: [RouterLink, Icon, FocusOnInit, GiftListEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen" animate.enter="screen-enter">
      <a routerLink="/admin" class="btn btn-ghost self-start">
        <app-icon name="arrowLeft" />
        <span>Voltar ao painel</span>
      </a>
      <h1 class="screen-title" appFocusOnInit>Dados da festa</h1>
      <form class="card flex flex-col gap-6" (submit)="$event.preventDefault(); save()" novalidate>
        <div class="flex flex-col gap-2">
          <label for="titulo" class="field-label">Nome do evento</label>
          <input #t id="titulo" class="field" maxlength="80" [value]="title()" (input)="title.set(t.value)" />
        </div>
        <div class="flex flex-col gap-2">
          <label for="data" class="field-label">Data e horário da festa</label>
          <input #d id="data" class="field" maxlength="80" placeholder="Ex.: Sábado, 24/12, às 19h" [value]="partyDate()" (input)="partyDate.set(d.value)" />
        </div>
        <div class="flex flex-col gap-2">
          <label for="local" class="field-label">Local</label>
          <input #l id="local" class="field" maxlength="120" placeholder="Ex.: Casa da vovó" [value]="partyPlace()" (input)="partyPlace.set(l.value)" />
        </div>
        <div class="flex flex-col gap-2">
          <label for="valor" class="field-label">Valor sugerido do presente</label>
          <input #v id="valor" class="field" maxlength="40" placeholder="Ex.: R$ 100" [value]="budget()" (input)="budget.set(v.value)" />
        </div>
        <app-gift-list-editor
          [(items)]="notices"
          legend="Avisos 📢"
          hint="Brincadeiras e recados divertidos para a família. Cada aviso aparece em uma linha, colorido, junto dos dados da festa."
          placeholder="Ex.: Quem chegar atrasado lava a louça!"
          itemLabel="Aviso"
          addLabel="Adicionar aviso"
          idPrefix="aviso"
          [max]="maxNotices"
          [maxLength]="noticeMaxLength"
          [limitLabel]="'Limite de ' + maxNotices + ' avisos.'"
        />
        <p class="field-error" role="alert">{{ error() }}</p>
        <button type="submit" class="btn btn-primary" [disabled]="saving()">
          <app-icon name="check" />
          <span>{{ saving() ? 'Salvando…' : 'Salvar dados da festa' }}</span>
        </button>
      </form>
    </section>
  `,
})
export class EventSettings {
  private readonly data = inject(AdminData);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly title = signal('');
  protected readonly partyDate = signal('');
  protected readonly partyPlace = signal('');
  protected readonly budget = signal('');
  protected readonly notices = signal<string[]>([]);
  protected readonly maxNotices = MAX_NOTICES;
  protected readonly noticeMaxLength = NOTICE_MAX_LENGTH;
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  private filled = false;

  constructor() {
    effect(() => {
      if (this.filled || this.data.eventLive().state === 'loading' || this.data.eventLive().state === 'idle') return;
      const e = this.data.event();
      untracked(() => {
        this.title.set(e.title);
        this.partyDate.set(e.partyDate);
        this.partyPlace.set(e.partyPlace);
        this.budget.set(e.budget);
        this.notices.set([...(e.notices ?? [])]);
        this.filled = true;
      });
    });
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      await this.data.saveEventDetails({
        title: this.title(),
        partyDate: this.partyDate(),
        partyPlace: this.partyPlace(),
        budget: this.budget(),
        notices: this.notices(),
      });
      this.toast.show('Dados da festa salvos!');
      await this.router.navigateByUrl('/admin');
    } catch {
      this.error.set('Não foi possível salvar. Verifique a internet e tente de novo.');
    } finally {
      this.saving.set(false);
    }
  }
}
