import { Injectable, signal } from '@angular/core';
import { readJson, writeJson } from '../utils/storage';

const KEY = 'amigo-secreto:som';

/**
 * Sininho natalino sintetizado com Web Audio API (0 KB de arquivo de áudio).
 * Desligado por padrão; a escolha fica salva no aparelho.
 */
@Injectable({ providedIn: 'root' })
export class SoundService {
  readonly enabled = signal<boolean>(readJson<boolean>(KEY, false));
  private readonly chime = new Chime();

  toggle(): void {
    const next = !this.enabled();
    this.enabled.set(next);
    writeJson(KEY, next);
    if (next) {
      this.unlock();
      this.playChime(0.5);
    }
  }

  /** Deve ser chamado dentro de um toque/clique (exigência dos navegadores). */
  unlock(): void {
    if (this.enabled()) this.chime.unlock();
  }

  playChime(volume = 0.7): void {
    if (this.enabled()) this.chime.play(volume);
  }
}

/** O som em si, sem saber de preferências nem do armazenamento do aparelho. */
export class Chime {
  private ctx: AudioContext | null = null;

  unlock(): void {
    try {
      const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx ??= new AudioCtor();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  /** Arpejo suave de sinos (Mi–Sol#–Si–Mi) com brilho de "guizo". */
  play(volume = 0.7): void {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    const master = ctx.createGain();
    master.gain.value = 0.18 * volume;
    master.connect(ctx.destination);

    const notes = [1318.5, 1661.2, 1975.5, 2637.0];
    notes.forEach((freq, i) => this.bell(ctx, master, freq, now + i * 0.14, 1.6));
    // guizos: pequenos toques agudos e rápidos
    for (let i = 0; i < 6; i++) {
      this.bell(ctx, master, 3800 + Math.random() * 1400, now + 0.05 + i * 0.09, 0.25, 0.35);
    }
    setTimeout(() => master.disconnect(), 3000);
  }

  private bell(ctx: AudioContext, out: AudioNode, freq: number, start: number, decay: number, level = 1): void {
    // fundamental + parcial inarmônico = timbre de sino
    for (const [ratio, gainLevel] of [
      [1, 1],
      [2.76, 0.35],
      [5.4, 0.12],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainLevel * level, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + decay / ratio);
      osc.connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + decay + 0.05);
    }
  }
}
