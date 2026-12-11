import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { Icon } from '../../shared/ui/icon';

/**
 * Procura o convite de um código de 4 números.
 * `true` = encontrado (quem chamou já levou a pessoa ao convite) · `false` = não existe.
 * Lançar erro = falha de conexão.
 */
export type CodeLookup = (code: string) => Promise<boolean>;

/** Campo grande do código de 4 números (tela inicial real e simulador). */
@Component({
  selector: 'app-code-form',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="card flex flex-col gap-5" (submit)="$event.preventDefault(); submit()" novalidate>
      <label [for]="fieldId()" class="text-xl font-bold text-center">Digite o seu código de 4 números</label>
      <input
        #input
        [id]="fieldId()"
        class="code-input"
        type="text"
        inputmode="numeric"
        pattern="[0-9]*"
        autocomplete="off"
        maxlength="4"
        placeholder="• • • •"
        [value]="code()"
        (input)="onInput(input)"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="fieldId() + '-ajuda ' + fieldId() + '-erro'"
        [disabled]="busy()"
      />
      <p [id]="fieldId() + '-ajuda'" class="text-center text-tinta-suave">{{ hint() }}</p>
      <p [id]="fieldId() + '-erro'" class="field-error text-center" role="alert">{{ error() }}</p>
      <button type="submit" class="btn btn-primary btn-xl w-full" [disabled]="busy()">
        <app-icon name="gift" />
        <span>{{ busy() ? 'Procurando…' : 'Entrar' }}</span>
      </button>
      <ng-content />
    </form>
  `,
})
export class CodeForm {
  readonly lookup = input.required<CodeLookup>();
  readonly fieldId = input('codigo');
  readonly hint = input('O código está na mensagem que você recebeu pelo WhatsApp.');

  protected readonly code = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  /** Preenche o campo sem enviar (botão "Preencher exemplo" do tutorial). */
  fill(code: string): void {
    this.code.set(code.replace(/\D/g, '').slice(0, 4));
    this.error.set('');
  }

  protected onInput(input: HTMLInputElement): void {
    const digits = input.value.replace(/\D/g, '').slice(0, 4);
    input.value = digits;
    this.code.set(digits);
    this.error.set('');
    if (digits.length === 4) void this.submit();
  }

  protected async submit(): Promise<void> {
    const code = this.code();
    if (this.busy()) return;
    if (code.length !== 4) {
      this.error.set('Digite os 4 números do seu código.');
      return;
    }
    this.busy.set(true);
    try {
      const found = await this.lookup()(code);
      if (!found) this.error.set('Não encontramos esse código. Confira os números e tente de novo.');
    } catch {
      this.error.set('Não conseguimos conectar. Verifique sua internet e tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }
}
