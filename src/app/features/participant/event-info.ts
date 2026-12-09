import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { EventDoc } from '../../core/models';
import { Garland } from '../../shared/ui/garland';
import { Icon } from '../../shared/ui/icon';

/** Moldura com os dados da festa e os "Avisos" (brincadeiras), enfeitada com pisca-pisca. */
@Component({
  selector: 'app-event-info',
  imports: [Icon, Garland],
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
        @if (notices().length) {
          <div class="party-notices">
            <h2 class="party-notices-title"><span aria-hidden="true">📢</span> Avisos</h2>
            <ul class="party-notice-list">
              @for (notice of notices(); track $index; let i = $index) {
                <li class="party-notice" [attr.data-tone]="i % 3">{{ notice }}</li>
              }
            </ul>
          </div>
        }
      </section>
    }
  `,
})
export class EventInfo {
  readonly event = input<EventDoc | null>(null);
  protected readonly hasDetails = computed(() => {
    const e = this.event();
    return !!e && !!(e.partyDate || e.partyPlace || e.budget);
  });
  protected readonly notices = computed(() => (this.event()?.notices ?? []).filter((n) => n.trim()));
}
