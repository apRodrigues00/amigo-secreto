import { readJson, removeKey, writeJson } from '../utils/storage';

/** Última pessoa que confirmou identidade neste aparelho (para "Continuar como…"). */
export interface RememberedGuest {
  token: string;
  participantId: string;
  name: string;
}

const LAST_KEY = 'amigo-secreto:ultimo';
const CONFIRMED_KEY = 'amigo-secreto:confirmados';

export function getRemembered(): RememberedGuest | null {
  const value = readJson<RememberedGuest | null>(LAST_KEY, null);
  return value && typeof value.token === 'string' && typeof value.name === 'string' ? value : null;
}

export function remember(guest: RememberedGuest): void {
  writeJson(LAST_KEY, guest);
  const confirmed = new Set(readJson<string[]>(CONFIRMED_KEY, []));
  confirmed.add(guest.token);
  writeJson(CONFIRMED_KEY, [...confirmed].slice(-10));
}

export function forget(token: string): void {
  const last = getRemembered();
  if (last?.token === token) removeKey(LAST_KEY);
  const confirmed = readJson<string[]>(CONFIRMED_KEY, []).filter((t) => t !== token);
  writeJson(CONFIRMED_KEY, confirmed);
}

export function forgetLast(): void {
  removeKey(LAST_KEY);
}

export function isConfirmed(token: string): boolean {
  return readJson<string[]>(CONFIRMED_KEY, []).includes(token);
}
