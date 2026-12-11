import { Injectable } from '@angular/core';

type ConfettiFn = typeof import('canvas-confetti');

let loader: Promise<ConfettiFn> | null = null;

/** Carrega o canvas-confetti (~6 KB) só quando necessário. */
export function preloadConfetti(): Promise<ConfettiFn> {
  loader ??= import('canvas-confetti').then((m) => m.default);
  return loader;
}

const COLORS = ['#B3121F', '#1F5D3A', '#C9971C', '#F3D98B', '#FFFFFF', '#E23A47'];

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Quem desenha os confetes: o canvas-confetti padrão (tela inteira) ou um canvas próprio. */
export type ConfettiFire = (options: NonNullable<Parameters<ConfettiFn>[0]>) => unknown;

/** Explosão festiva de confetes e estrelas ao abrir o presente. */
export function burstWith(fire: ConfettiFire): void {
  const base = { colors: COLORS, disableForReducedMotion: true, zIndex: 80, ticks: 260 } as const;
  fire({ ...base, particleCount: 110, spread: 100, startVelocity: 48, origin: { y: 0.55 }, shapes: ['star', 'circle', 'square'], scalar: 1.15 });
  setTimeout(() => {
    fire({ ...base, particleCount: 55, angle: 60, spread: 60, startVelocity: 55, origin: { x: 0, y: 0.75 } });
    fire({ ...base, particleCount: 55, angle: 120, spread: 60, startVelocity: 55, origin: { x: 1, y: 0.75 } });
  }, 320);
}

/** Chuvinha de estrelas douradas ao mostrar o resultado. */
export function sparkleWith(fire: ConfettiFire): void {
  fire({
    particleCount: 40,
    spread: 140,
    startVelocity: 26,
    gravity: 0.6,
    origin: { y: 0.3 },
    shapes: ['star'],
    colors: ['#C9971C', '#F3D98B', '#FFFFFF'],
    scalar: 1.3,
    ticks: 220,
    zIndex: 80,
    disableForReducedMotion: true,
  });
}

export async function celebrate(): Promise<void> {
  if (prefersReducedMotion()) return;
  burstWith(await preloadConfetti());
}

export async function sparkleStars(): Promise<void> {
  if (prefersReducedMotion()) return;
  sparkleWith(await preloadConfetti());
}

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Efeitos de comemoração como serviço injetável: as telas usam este serviço,
 * e a prévia do tutorial troca por uma versão silenciosa (sem confete na tela inteira).
 */
@Injectable({ providedIn: 'root' })
export class Celebration {
  preload(): void {
    void preloadConfetti();
  }

  burst(): void {
    void celebrate();
  }

  sparkle(): void {
    void sparkleStars();
  }
}
