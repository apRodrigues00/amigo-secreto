import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { InviteStore } from './invite.store';

@Component({
  selector: 'app-redraw-alert',
  imports: [Icon, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen">
      <div class="alert-banner" role="alert">
        <span class="alert-banner-icon"><app-icon name="refresh" [size]="40" /></span>
        <h1 class="screen-title" appFocusOnInit>O sorteio foi refeito!</h1>
        <p class="text-xl leading-relaxed">
          Alguém entrou ou saiu do Amigo Secreto, então o sorteio foi feito de novo.
          <strong>O Amigo Secreto que você viu antes não vale mais.</strong>
        </p>
        <p class="text-xl">Clique abaixo para sortear o seu novo Amigo Secreto.</p>
      </div>
      <button type="button" class="btn btn-primary btn-xl w-full pulse-soft" (click)="store.ackRedraw()">
        <app-icon name="gift" />
        <span>Sortear meu novo Amigo Secreto</span>
      </button>
    </section>
  `,
})
export class RedrawAlert {
  protected readonly store = inject(InviteStore);
}
