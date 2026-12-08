import { secureRandomInt } from './random';

/**
 * Algoritmo de Sattolo: gera uma permutação cíclica uniforme de 0..n-1.
 * O resultado é UM ÚNICO ciclo fechado — ninguém tira a si mesmo e, com n ≥ 3,
 * nunca há pares recíprocos (A tira B e B tira A).
 * `p[i]` = índice de quem a pessoa `i` tirou.
 */
export function sattoloCycle(n: number, randomInt: (max: number) => number = secureRandomInt): number[] {
  if (!Number.isInteger(n) || n < 3) {
    throw new RangeError('O sorteio precisa de pelo menos 3 participantes');
  }
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i); // 0..i-1 (nunca i): é isso que garante o ciclo único
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/** Verifica se `p` é um ciclo único sem pontos fixos (usado nos testes). */
export function isSingleCycle(p: readonly number[]): boolean {
  if (p.length === 0) return false;
  const seen = new Set<number>();
  let current = 0;
  for (let step = 0; step < p.length; step++) {
    if (seen.has(current)) return false;
    seen.add(current);
    current = p[current];
  }
  return current === 0 && seen.size === p.length;
}
