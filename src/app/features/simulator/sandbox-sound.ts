import { Injectable } from '@angular/core';
import { SoundService } from '../../core/ui/sound.service';

/**
 * Som do simulador: o mesmo sininho, mas ligar/desligar NÃO é salvo no aparelho
 * (não mexe na preferência real guardada no localStorage).
 */
@Injectable()
export class SandboxSoundService extends SoundService {
  override toggle(): void {
    const next = !this.enabled();
    this.enabled.set(next);
    if (next) {
      this.unlock();
      this.playChime(0.5);
    }
  }
}
