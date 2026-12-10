import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { EventDoc, EventNotice } from '../../core/models';
import type { ChatPerson } from '../../core/utils/notices';
import { Garland } from '../../shared/ui/garland';
import { Icon } from '../../shared/ui/icon';
import { NoticesChat } from '../../shared/ui/notices-chat';

/** Moldura com os dados da festa e o mural (chat da família), enfeitada com pisca-pisca. */
@Component({
  selector: 'app-event-info',
  imports: [Icon, Garland, NoticesChat],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hasDetails() || notices().length) {
      <section class="event-info event-info-lit" aria-label="Informações da festa">
        <app-garland [count]="9" />
        @if (hasDetails()) {
          <ul class="event-info-list">
            @if (event()?.partyDate) {
              <li><app-icon name="calendar" /><span><strong>Quando:</strong> {{ event()?.partyDate }}</span></li>
            }
            @if (event()?.partyPlace) {
              <li><app-icon name="pin" /><span><strong>Onde:</strong> {{ event()?.partyPlace }}</span></li>
            }
            @if (event()?.budget) {
              <li><app-icon name="coin" /><span><strong>Valor sugerido:</strong> {{ event()?.budget }}</span></li>
            }
          </ul>
        }
        <app-notices-chat [notices]="notices()" [people]="people()" />
      </section>
    }
  `,
})
export class EventInfo {
  readonly event = input<EventDoc | null>(null);
  /** Mural já normalizado (InviteFlow.notices). */
  readonly notices = input<readonly EventNotice[]>([]);
  /** Autores do mural (InviteFlow.noticeAuthors). */
  readonly people = input<ReadonlyMap<string, ChatPerson>>(new Map());
  protected readonly hasDetails = computed(() => {
    const e = this.event();
    return !!e && !!(e.partyDate || e.partyPlace || e.budget);
  });
}
