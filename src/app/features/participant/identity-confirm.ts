import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Avatar } from '../../shared/ui/avatar';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { InviteFlow } from './invite-flow';

@Component({
  selector: 'app-identity-confirm',
  imports: [Avatar, Icon, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.meData(); as me) {
      <section class="screen items-center text-center">
        <app-avatar [name]="me.name" [photo]="me.photo" [size]="148" [sizeSm]="200" [ring]="true" [alt]="false" />
        <h1 class="screen-title" appFocusOnInit>Olá, {{ me.name }}!<br />É você?</h1>
        <div class="w-full flex flex-col gap-4">
          <button type="button" class="btn btn-primary btn-xl w-full" (click)="store.confirmIdentity()">
            <app-icon name="check" />
            <span>Sim, sou eu!</span>
          </button>
          <button type="button" class="btn btn-secondary w-full" (click)="store.rejectIdentity()">
            <app-icon name="x" />
            <span>Não sou eu</span>
          </button>
        </div>
      </section>
    }
  `,
})
export class IdentityConfirm {
  protected readonly store = inject(InviteFlow);
}
