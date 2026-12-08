/** Inteiro uniforme em [0, maxExclusive) usando crypto.getRandomValues (sem viés de módulo). */
export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 2 ** 32) {
    throw new RangeError('maxExclusive inválido');
  }
  const range = 2 ** 32;
  const limit = range - (range % maxExclusive);
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % maxExclusive;
}

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** Token secreto do link mágico (~131 bits de entropia). */
export function generateToken(length = 22): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += TOKEN_ALPHABET[secureRandomInt(TOKEN_ALPHABET.length)];
  }
  return out;
}

/** Código curto de 4 dígitos que ainda não está em uso. */
export function generateShortCode(used: ReadonlySet<string>): string {
  if (used.size >= 9000) throw new Error('Não há mais códigos disponíveis');
  for (;;) {
    const code = String(1000 + secureRandomInt(9000)); // 1000–9999: sem zero à esquerda
    if (!used.has(code)) return code;
  }
}
