import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Avatar } from '../../shared/ui/avatar';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { InviteStore } from './invite.store';

@Component({
  selector: 'app-identity-confirm',
  imports: [Avatar, Icon, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.meData(); as me) {
      <section class="screen items-center text-center">
        <app-avatar [name]="me.name" [photo]="me.photo" [size]="200" [ring]="true" [alt]="false" />
        <h1 class="screen-title" appFocusOnInit>Olá, {{ me.name }}!<br />É você?</h1>
        <div class="w-full flex flex-col gap-4">
          <button type="button" class="btn btn-primary btn-xl w-full" (click)="yes()">
            <app-icon name="check" />
            <span>Sim, sou eu!</span>
          </button>
          <button type="button" class="btn btn-secondary w-full" (click)="no()">
            <app-icon name="x" />
            <span>Não sou eu</span>
          </button>
        </div>
      </section>
    }
  `,
})
export class IdentityConfirm {
  protected readonly store = inject(InviteStore);
  private readonly router = inject(Router);

  protected yes(): void {
    this.store.confirmIdentity();
  }

  protected no(): void {
    this.store.rejectIdentity();
    void this.router.navigate(['/'], {
      state: { notice: 'Tudo bem! Digite o seu código abaixo, ou peça o seu link para quem está organizando.' },
    });
  }
}
