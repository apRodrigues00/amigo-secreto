import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Celebration } from '../../core/ui/celebrate';
import { Avatar } from '../../shared/ui/avatar';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { EventInfo } from './event-info';
import { InviteFlow } from './invite-flow';

@Component({
  selector: 'app-result',
  imports: [Avatar, Icon, EventInfo, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen items-center text-center">
      <h1 class="screen-title" appFocusOnInit>Seu Amigo Secreto</h1>

      @if (hidden()) {
        <button type="button" class="reveal-cover" (click)="show()">
          <span class="reveal-cover-gift" aria-hidden="true">🎁</span>
          <span class="flex items-center gap-2 sm:gap-3 text-xl sm:text-2xl font-bold">
            <app-icon name="eye" [size]="28" />
            <span>Toque para mostrar quem você tirou</span>
          </span>
          <span class="text-base sm:text-lg text-tinta-suave">Deixamos escondido para ninguém espiar 😉</span>
        </button>
      } @else {
        @if (store.receiverData(); as friend) {
          <div class="result-card" [class.is-fresh]="fresh">
            <app-avatar [name]="friend.name" [photo]="friend.photo" [size]="148" [sizeSm]="200" [ring]="true" [alt]="false" />
            <p class="result-name">{{ friend.name }}</p>

            <div class="w-full text-left">
              <h2 class="gift-title"><app-icon name="gift" [size]="20" /><span>Sugestões de presente</span></h2>
              @if (friend.gifts.length) {
                <ul class="gift-list">
                  @for (g of friend.gifts; track $index) {
                    <li><span class="gift-bullet" aria-hidden="true">★</span><span>{{ g }}</span></li>
                  }
                </ul>
              } @else {
                <p class="text-sm sm:text-base text-tinta-suave">Ainda não há sugestões. Que tal uma surpresa feita com carinho?</p>
              }
            </div>
          </div>
          <button type="button" class="btn btn-secondary w-full" (click)="hidden.set(true)">
            <app-icon name="eyeOff" />
            <span>Esconder nome</span>
          </button>
        }
      }

      <app-event-info [event]="store.eventData()" [notices]="store.notices()" [people]="store.noticeAuthors()" />
      <p class="text-lg sm:text-xl font-bold text-pinheiro">Guarde segredo! 🤫 Feliz Natal! 🎄</p>
    </section>
  `,
})
export class Result {
  protected readonly store = inject(InviteFlow);
  /** Logo após a animação, aparece visível; ao voltar depois, começa escondido. */
  protected readonly fresh = this.store.justRevealed();
  protected readonly hidden = signal(!this.fresh);

  constructor() {
    if (this.fresh) inject(Celebration).sparkle();
  }

  protected show(): void {
    this.hidden.set(false);
  }
}
