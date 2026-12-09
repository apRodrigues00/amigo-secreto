/** localStorage à prova de falhas (navegadores internos/aba anônima podem bloquear). */
export function readJson<T>(key: string, fallback: T): T {
  return readFrom(() => localStorage, key, fallback);
}

export function writeJson(key: string, value: unknown): void {
  writeTo(() => localStorage, key, value);
}

export function removeKey(key: string): void {
  removeFrom(() => localStorage, key);
}

/** sessionStorage (some ao fechar a aba), com a mesma proteção contra falhas. */
export function readSessionJson<T>(key: string, fallback: T): T {
  return readFrom(() => sessionStorage, key, fallback);
}

export function writeSessionJson(key: string, value: unknown): void {
  writeTo(() => sessionStorage, key, value);
}

export function removeSessionKey(key: string): void {
  removeFrom(() => sessionStorage, key);
}

function readFrom<T>(area: () => Storage, key: string, fallback: T): T {
  try {
    const raw = area().getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeTo(area: () => Storage, key: string, value: unknown): void {
  try {
    area().setItem(key, JSON.stringify(value));
  } catch {
    /* sem armazenamento: o app continua funcionando, só não lembra */
  }
}

function removeFrom(area: () => Storage, key: string): void {
  try {
    area().removeItem(key);
  } catch {
    /* ignora */
  }
}
