import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { GiftReveal } from './gift-reveal';
import { IdentityConfirm } from './identity-confirm';
import { InviteFlow } from './invite-flow';
import { RedrawAlert } from './redraw-alert';
import { Result } from './result';
import { Waiting } from './waiting';

/**
 * Todas as telas do participante, escolhidas pela máquina de estados.
 * Usa o `InviteFlow` fornecido pelo pai: o real (/convite/:token) ou o do simulador.
 */
@Component({
  selector: 'app-invite-flow',
  imports: [Icon, FocusOnInit, IdentityConfirm, Waiting, RedrawAlert, GiftReveal, Result],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = store.screen();
    @if (s === 'loading') {
      <section class="screen items-center text-center" role="status">
        <div class="loading-ornament" aria-hidden="true"></div>
        <p class="screen-lead">Carregando o seu convite…</p>
      </section>
    } @else if (s === 'offline') {
      <section class="screen items-center text-center" animate.enter="screen-enter">
        <div class="loading-ornament" aria-hidden="true"></div>
        <h1 class="screen-title" appFocusOnInit>Sua internet parece fraca ou sem sinal</h1>
        <p class="screen-lead" role="status">Assim que ela voltar, a tela atualiza sozinha!</p>
        <button type="button" class="btn btn-primary btn-xl w-full" (click)="store.retry()">
          <app-icon name="refresh" />
          <span>Tentar de novo</span>
        </button>
      </section>
    } @else if (s === 'not-found') {
      <section class="screen text-center" animate.enter="screen-enter">
        <h1 class="screen-title" appFocusOnInit>Não encontramos esse convite</h1>
        <p class="screen-lead">O link pode estar incompleto. Tente digitar o seu código de 4 números.</p>
        <button type="button" class="btn btn-primary btn-xl w-full" (click)="store.goHome()">
          <app-icon name="home" />
          <span>Digitar meu código</span>
        </button>
      </section>
    } @else if (s === 'error') {
      <section class="screen text-center" animate.enter="screen-enter">
        <h1 class="screen-title" appFocusOnInit>Ops! Não conseguimos conectar</h1>
        <p class="screen-lead">Verifique se a internet está ligada e tente de novo.</p>
        <button type="button" class="btn btn-primary btn-xl w-full" (click)="store.retry()">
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
export class InviteFlowView {
  protected readonly store = inject(InviteFlow);
}
