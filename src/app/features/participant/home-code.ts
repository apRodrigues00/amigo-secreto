import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { doc, getDoc } from 'firebase/firestore';
import { PARTICIPANT_DB } from '../../core/firebase/participant-firebase';
import type { CodeDoc, ParticipantDoc } from '../../core/models';
import { forgetLast, getRemembered, type RememberedGuest } from '../../core/ui/remembered-guest';
import { firstName } from '../../core/utils/text';
import { Avatar } from '../../shared/ui/avatar';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-home-code',
  imports: [Icon, Avatar, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen" animate.enter="screen-enter">
      <div class="text-center flex flex-col items-center gap-3">
        <div class="hero-star" aria-hidden="true">★</div>
        <h1 class="screen-title" appFocusOnInit>Amigo Secreto de Natal</h1>
        <p class="screen-lead">Que alegria ter você aqui! 🎄</p>
      </div>

      @if (notice) {
        <p class="notice" role="status">{{ notice }}</p>
      }

      @if (mode() === 'choose' && remembered(); as guest) {
        <div class="card flex flex-col items-center gap-5 text-center" animate.enter="screen-enter">
          <app-avatar [name]="guest.name" [photo]="rememberedPhoto()" [size]="128" [ring]="true" [alt]="false" />
          <p class="text-xl">Que bom te ver de novo!</p>
          <button type="button" class="btn btn-primary btn-xl w-full" (click)="continueAs(guest)">
            <app-icon name="play" />
            <span>Continuar como {{ first(guest.name) }}</span>
          </button>
          <button type="button" class="btn btn-secondary btn-xl w-full" (click)="useOtherCode()">
            <app-icon name="users" />
            <span>Entrar com outro código / Sou outra pessoa</span>
          </button>
        </div>
      } @else {
        <form class="card flex flex-col gap-5" (submit)="$event.preventDefault(); submit()" novalidate>
          <label for="codigo" class="text-xl font-bold text-center">Digite o seu código de 4 números</label>
          <input
            #input
            id="codigo"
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
            aria-describedby="codigo-ajuda codigo-erro"
            [disabled]="busy()"
          />
          <p id="codigo-ajuda" class="text-center text-tinta-suave">
            O código está na mensagem que você recebeu pelo WhatsApp.
          </p>
          <p id="codigo-erro" class="field-error text-center" role="alert">{{ error() }}</p>
          <button type="submit" class="btn btn-primary btn-xl w-full" [disabled]="busy()">
            <app-icon name="gift" />
            <span>{{ busy() ? 'Procurando…' : 'Entrar' }}</span>
          </button>
          @if (remembered()) {
            <button type="button" class="btn btn-ghost w-full" (click)="mode.set('choose')">
              <app-icon name="arrowLeft" />
              <span>Voltar</span>
            </button>
          }
        </form>
      }
    </section>
  `,
})
export class HomeCode {
  private readonly db = inject(PARTICIPANT_DB);
  private readonly router = inject(Router);

  protected readonly remembered = signal<RememberedGuest | null>(getRemembered());
  protected readonly rememberedPhoto = signal<string | null>(null);
  protected readonly mode = signal<'choose' | 'code'>(this.remembered() ? 'choose' : 'code');
  protected readonly code = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice: string | null =
    typeof history !== 'undefined' && typeof history.state?.notice === 'string' ? history.state.notice : null;

  protected readonly first = firstName;

  constructor() {
    const guest = this.remembered();
    if (guest?.participantId) {
      getDoc(doc(this.db, 'participants', guest.participantId))
        .then((snap) => {
          if (!snap.exists()) {
            forgetLast();
            this.remembered.set(null);
            this.mode.set('code');
            return;
          }
          this.rememberedPhoto.set((snap.data() as ParticipantDoc).photo ?? null);
        })
        .catch(() => undefined);
    }
  }

  protected continueAs(guest: RememberedGuest): void {
    void this.router.navigate(['/convite', guest.token]);
  }

  protected useOtherCode(): void {
    this.mode.set('code');
    this.code.set('');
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
      const snap = await getDoc(doc(this.db, 'codes', code));
      if (!snap.exists()) {
        this.error.set('Não encontramos esse código. Confira os números e tente de novo.');
        return;
      }
      await this.router.navigate(['/convite', (snap.data() as CodeDoc).token]);
    } catch {
      this.error.set('Não conseguimos conectar. Verifique sua internet e tente de novo.');
    } finally {
      this.busy.set(false);
    }
  }
}
