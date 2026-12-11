import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { copyText } from '../../core/utils/clipboard';
import { byName } from '../../core/utils/text';
import { hasGifts, missingGiftsMessage, whatsappUrl } from '../../core/utils/whatsapp';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast';

/** O mínimo de cada participante que este cartão precisa. */
export interface GiftsPerson {
  id: string;
  name: string;
  gifts: string[];
}

/**
 * Cartão do painel: quem ainda não tem sugestões de presente, com uma mensagem
 * pronta para avisar no grupo da família (WhatsApp ou copiar e colar).
 */
@Component({
  selector: 'app-missing-gifts',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card missing-gifts" [class.is-done]="!missing().length">
      @if (missing().length) {
        <div class="flex items-start gap-3">
          <span class="missing-gifts-icon" aria-hidden="true">🎁</span>
          <div class="flex flex-col gap-1 min-w-0">
            <h2 class="text-xl sm:text-2xl font-bold leading-tight">
              Ainda sem sugestões de presente ({{ missing().length }})
            </h2>
            <p class="text-tinta-suave">Avise no grupo da família para essas pessoas mandarem ideias.</p>
          </div>
        </div>

        <ul class="missing-gifts-names" aria-label="Pessoas sem presentes cadastrados">
          @for (p of missing(); track p.id) {
            <li class="chip">{{ p.name }}</li>
          }
        </ul>

        <details class="missing-gifts-preview">
          <summary>Ver a mensagem que será enviada</summary>
          <p class="missing-gifts-message">{{ message() }}</p>
        </details>

        <div class="participant-actions">
          <button type="button" class="btn btn-whatsapp" (click)="share()">
            <app-icon name="whatsapp" />
            <span>Enviar no WhatsApp</span>
          </button>
          <button type="button" class="btn btn-secondary" (click)="copyMessage()">
            <app-icon name="copy" />
            <span>Copiar mensagem</span>
          </button>
          <button type="button" class="btn btn-ghost" (click)="copyNames()">
            <app-icon name="users" />
            <span>Copiar só os nomes</span>
          </button>
        </div>
      } @else {
        <p class="text-lg font-bold flex items-center gap-2">
          <span aria-hidden="true">🎉</span>
          <span>Todo mundo já tem sugestões de presente cadastradas!</span>
        </p>
      }
    </div>
  `,
})
export class MissingGifts {
  readonly people = input.required<readonly GiftsPerson[]>();
  readonly eventTitle = input.required<string>();

  private readonly toast = inject(ToastService);

  protected readonly missing = computed(() => this.people().filter((p) => !hasGifts(p.gifts)).sort(byName));
  protected readonly message = computed(() =>
    missingGiftsMessage({ names: this.missing().map((p) => p.name), eventTitle: this.eventTitle() }),
  );

  /** Abre o WhatsApp com a mensagem pronta; lá a pessoa escolhe o grupo. */
  protected share(): void {
    window.open(whatsappUrl(this.message()), '_blank', 'noopener');
  }

  protected async copyMessage(): Promise<void> {
    const ok = await copyText(this.message());
    this.toast.show(
      ok ? 'Mensagem copiada! Agora é só colar no grupo. 📋' : 'Não foi possível copiar a mensagem.',
      ok ? 'success' : 'error',
    );
  }

  protected async copyNames(): Promise<void> {
    const ok = await copyText(this.missing().map((p) => p.name).join('\n'));
    this.toast.show(ok ? 'Nomes copiados!' : 'Não foi possível copiar os nomes.', ok ? 'success' : 'error');
  }
}
