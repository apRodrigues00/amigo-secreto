import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { EventDoc } from '../../core/models';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-event-info',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (hasDetails()) {
      <ul class="event-info" aria-label="Informações da festa">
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
  `,
})
export class EventInfo {
  readonly event = input<EventDoc | null>(null);
  protected readonly hasDetails = computed(() => {
    const e = this.event();
    return !!e && !!(e.partyDate || e.partyPlace || e.budget);
  });
}
