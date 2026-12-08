import { generateShortCode, generateToken, secureRandomInt } from './random';

describe('random', () => {
  it('secureRandomInt fica no intervalo', () => {
    for (let i = 0; i < 2000; i++) {
      const v = secureRandomInt(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
    }
  });

  it('token tem 22 caracteres seguros para URL e não se repete', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const t = generateToken();
      expect(t).toMatch(/^[A-Za-z0-9]{22}$/);
      seen.add(t);
    }
    expect(seen.size).toBe(500);
  });

  it('código curto tem 4 dígitos e evita códigos já usados', () => {
    const used = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const c = generateShortCode(used);
      expect(c).toMatch(/^[1-9][0-9]{3}$/);
      expect(used.has(c)).toBe(false);
      used.add(c);
    }
  });
});
