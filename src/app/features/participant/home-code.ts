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
import { CodeForm, type CodeLookup } from './code-form';

@Component({
  selector: 'app-home-code',
  imports: [Icon, Avatar, FocusOnInit, CodeForm],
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
          <app-avatar [name]="guest.name" [photo]="rememberedPhoto()" [size]="104" [sizeSm]="128" [ring]="true" [alt]="false" />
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
        <app-code-form [lookup]="findCode">
          @if (remembered()) {
            <button type="button" class="btn btn-ghost w-full" (click)="mode.set('choose')">
              <app-icon name="arrowLeft" />
              <span>Voltar</span>
            </button>
          }
        </app-code-form>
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
  }

  protected readonly findCode: CodeLookup = async (code) => {
    const snap = await getDoc(doc(this.db, 'codes', code));
    if (!snap.exists()) return false;
    await this.router.navigate(['/convite', (snap.data() as CodeDoc).token]);
    return true;
  };
}
