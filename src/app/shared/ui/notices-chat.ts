import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { EventNotice } from '../../core/models';
import { buildChat, type ChatPerson } from '../../core/utils/notices';
import { Avatar } from './avatar';

/**
 * Mural da festa em formato de "chat de grupo da família".
 * Usado pelo participante, pela prévia do painel e pelo simulador: quem chama
 * entrega os recados e um mapa ID → {nome, foto} (só o que já tem carregado).
 * Recado sem autor, ou de alguém que foi removido, vira aviso da organização.
 */
@Component({
  selector: 'app-notices-chat',
  imports: [Avatar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (messages().length) {
      <section class="chat" [attr.aria-label]="title()">
        <h2 class="chat-title"><span aria-hidden="true">💬</span> {{ title() }}</h2>
        <ol class="chat-list">
          @for (m of messages(); track m.id; let i = $index) {
            @if (m.author; as a) {
              <li class="chat-msg" [style.--i]="i">
                <app-avatar [name]="a.name" [photo]="a.photo" [size]="36" [sizeSm]="40" [alt]="false" />
                <div class="chat-bubble">
                  <p class="chat-name" [attr.data-tone]="a.tone">{{ a.name }}</p>
                  <p class="chat-text">{{ m.text }}</p>
                </div>
              </li>
            } @else {
              <li class="chat-msg chat-msg-general" [style.--i]="i">
                <div class="chat-general">
                  <p class="chat-general-label"><span aria-hidden="true">🎅</span> Organização</p>
                  <p class="chat-text">{{ m.text }}</p>
                </div>
              </li>
            }
          }
        </ol>
      </section>
    }
  `,
})
export class NoticesChat {
  readonly notices = input<readonly EventNotice[]>([]);
  readonly people = input<ReadonlyMap<string, ChatPerson>>(new Map());
  readonly title = input('Recados da Galera');
  protected readonly messages = computed(() => buildChat(this.notices(), this.people()));
}
