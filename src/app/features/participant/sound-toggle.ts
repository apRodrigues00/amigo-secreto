import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SoundService } from '../../core/ui/sound.service';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'app-sound-toggle',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="btn btn-ghost" [attr.aria-pressed]="sound.enabled()" (click)="sound.toggle()">
      <app-icon [name]="sound.enabled() ? 'soundOn' : 'soundOff'" />
      <span>{{ sound.enabled() ? 'Desligar som' : 'Ligar som' }}</span>
    </button>
  `,
})
export class SoundToggle {
  protected readonly sound = inject(SoundService);
}
