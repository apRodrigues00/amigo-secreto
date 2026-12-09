import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { InviteFlow } from './invite-flow';
import { InviteFlowView } from './invite-flow-view';
import { InviteStore } from './invite.store';

/** /convite/:token — todo o fluxo do participante numa única URL. */
@Component({
  selector: 'app-invite-page',
  imports: [InviteFlowView],
  providers: [InviteStore, { provide: InviteFlow, useExisting: InviteStore }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-invite-flow />`,
})
export class InvitePage {
  /** vem da rota via withComponentInputBinding() */
  readonly token = input<string>('');
  private readonly store = inject(InviteStore);

  constructor() {
    effect(() => this.store.setToken(this.token().trim() || null));
  }
}
