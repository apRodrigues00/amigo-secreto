import { isSingleCycle, sattoloCycle } from './sattolo';

describe('sattoloCycle (motor do sorteio)', () => {
  it('recusa menos de 3 participantes', () => {
    expect(() => sattoloCycle(0)).toThrow();
    expect(() => sattoloCycle(2)).toThrow();
  });

  it('10.000 sorteios: ninguém tira a si mesmo, ciclo único e sem pares recíprocos', () => {
    for (let run = 0; run < 10_000; run++) {
      const n = 3 + (run % 28); // 3..30 participantes
      const p = sattoloCycle(n);
      expect(p.length).toBe(n);
      expect(new Set(p).size).toBe(n); // é uma permutação (todos recebem exatamente 1 vez)
      for (let i = 0; i < n; i++) {
        expect(p[i]).not.toBe(i); // ninguém tira a si mesmo
        expect(p[p[i]]).not.toBe(i); // sem A↔B
      }
      expect(isSingleCycle(p)).toBe(true);
    }
  });

  it('é aproximadamente uniforme entre os (n-1)! ciclos possíveis (n=4 → 6 ciclos)', () => {
    const counts = new Map<string, number>();
    const runs = 30_000;
    for (let i = 0; i < runs; i++) {
      const key = sattoloCycle(4).join(',');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    for (const c of counts.values()) {
      expect(c / runs).toBeGreaterThan(1 / 6 - 0.02);
      expect(c / runs).toBeLessThan(1 / 6 + 0.02);
    }
  });

  it('isSingleCycle detecta permutações com ponto fixo ou ciclos separados', () => {
    expect(isSingleCycle([1, 2, 0])).toBe(true);
    expect(isSingleCycle([0, 2, 1])).toBe(false); // ponto fixo
    expect(isSingleCycle([1, 0, 3, 2])).toBe(false); // dois ciclos A↔B
  });
});
