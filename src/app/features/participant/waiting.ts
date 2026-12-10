import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { firstName } from '../../core/utils/text';
import { Avatar } from '../../shared/ui/avatar';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { EventInfo } from './event-info';
import { InviteFlow } from './invite-flow';

@Component({
  selector: 'app-waiting',
  imports: [Avatar, EventInfo, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen">
      @if (store.meData(); as me) {
        <div class="flex items-center gap-4">
          <app-avatar [name]="me.name" [photo]="me.photo" [size]="64" [sizeSm]="88" [ring]="true" [alt]="false" />
          <p class="text-xl sm:text-2xl font-bold">Oi, {{ first(me.name) }}! 👋</p>
        </div>
      }

      <div class="card text-center flex flex-col items-center gap-4">
        <div class="mini-gift" aria-hidden="true"><span class="mini-gift-lid"></span><span class="mini-gift-body"></span></div>
        @if (adjusting()) {
          <h1 class="screen-title" appFocusOnInit>Estamos ajustando o sorteio</h1>
          <p class="screen-lead">
            Alguém entrou ou saiu do Amigo Secreto. Em instantes o sorteio será refeito e esta tela vai mudar sozinha.
          </p>
        } @else {
          <h1 class="screen-title" appFocusOnInit>O sorteio vai começar em breve!</h1>
          <p class="screen-lead">
            Assim que tudo estiver pronto, esta tela muda sozinha. Pode deixar aberta ou voltar mais tarde pelo mesmo
            link.
          </p>
        }
        <p class="waiting-dots" role="status"><span>Aguardando</span><span aria-hidden="true" class="dots"></span></p>
      </div>

      <app-event-info [event]="store.eventData()" [notices]="store.notices()" [people]="store.noticeAuthors()" />

      @if (store.everyone().length) {
        <div class="card">
          <h2 class="section-title">Quem vai participar ({{ store.everyone().length }})</h2>
          <ul class="people-grid">
            @for (p of store.everyone(); track p.id) {
              <li class="person">
                <app-avatar [name]="p.name" [photo]="p.photo" [size]="46" [sizeSm]="64" [alt]="false" />
                <span class="person-name">{{ p.name }}</span>
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class Waiting {
  protected readonly store = inject(InviteFlow);
  protected readonly adjusting = computed(() => this.store.view().waitingReason === 'adjusting');
  protected readonly first = firstName;
}
