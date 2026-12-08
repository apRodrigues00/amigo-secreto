import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { GiftReveal } from './gift-reveal';
import { IdentityConfirm } from './identity-confirm';
import { InviteStore } from './invite.store';
import { RedrawAlert } from './redraw-alert';
import { Result } from './result';
import { Waiting } from './waiting';

/** /convite/:token — todo o fluxo do participante numa única URL. */
@Component({
  selector: 'app-invite-page',
  imports: [RouterLink, Icon, FocusOnInit, IdentityConfirm, Waiting, RedrawAlert, GiftReveal, Result],
  providers: [InviteStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = store.screen();
    @if (s === 'loading') {
      <section class="screen items-center text-center" role="status">
        <div class="loading-ornament" aria-hidden="true"></div>
        <p class="screen-lead">Carregando o seu convite…</p>
      </section>
    } @else if (s === 'not-found') {
      <section class="screen text-center" animate.enter="screen-enter">
        <h1 class="screen-title" appFocusOnInit>Não encontramos esse convite</h1>
        <p class="screen-lead">O link pode estar incompleto. Tente digitar o seu código de 4 números.</p>
        <a routerLink="/" class="btn btn-primary btn-xl w-full">
          <app-icon name="home" />
          <span>Digitar meu código</span>
        </a>
      </section>
    } @else if (s === 'error') {
      <section class="screen text-center" animate.enter="screen-enter">
        <h1 class="screen-title" appFocusOnInit>Ops! Não conseguimos conectar</h1>
        <p class="screen-lead">Verifique se a internet está ligada e tente de novo.</p>
        <button type="button" class="btn btn-primary btn-xl w-full" (click)="reload()">
          <app-icon name="refresh" />
          <span>Tentar de novo</span>
        </button>
      </section>
    } @else if (s === 'confirm') {
      <app-identity-confirm animate.enter="screen-enter" />
    } @else if (s === 'waiting') {
      <app-waiting animate.enter="screen-enter" />
    } @else if (s === 'redrawn') {
      <app-redraw-alert animate.enter="screen-enter" />
    } @else if (s === 'ready' || s === 'reveal') {
      <app-gift-reveal animate.enter="screen-enter" />
    } @else if (s === 'result') {
      <app-result animate.enter="screen-enter" />
    }
  `,
})
export class InvitePage {
  /** vem da rota via withComponentInputBinding() */
  readonly token = input<string>('');
  protected readonly store = inject(InviteStore);

  constructor() {
    effect(() => this.store.setToken(this.token().trim() || null));
  }

  protected reload(): void {
    location.reload();
  }
}
