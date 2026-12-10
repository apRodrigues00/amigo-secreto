import { MAX_NOTICES, NOTICE_MAX_LENGTH, type EventNotice } from '../models';
import { generateToken } from './random';

/** O que o mural precisa saber de quem escreveu (nome e foto vêm de `participants`). */
export interface ChatPerson {
  name: string;
  photo: string | null;
}

/** Cores dos nomes no mural (vermelho natal, verde pinheiro, âmbar escuro, bordô). */
export const CHAT_TONES = 4;

/** Uma linha pronta para o mural. `author` null = aviso geral (ou autor que foi removido). */
export interface ChatMessage {
  id: string;
  text: string;
  author: (ChatPerson & { id: string; tone: number }) | null;
}

export function newNoticeId(): string {
  return generateToken(12);
}

/**
 * Lê o mural gravado em `event/current` de forma retrocompatível:
 * - texto simples (formato antigo) → aviso geral;
 * - objeto sem `authorParticipantId` → aviso geral;
 * - itens vazios ou inválidos são ignorados; IDs repetidos ganham sufixo.
 */
export function normalizeNotices(raw: unknown): EventNotice[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: EventNotice[] = [];
  raw.forEach((item: unknown, index) => {
    let text: unknown;
    let id: unknown;
    let author: unknown = null;
    if (typeof item === 'string') {
      text = item;
    } else if (item && typeof item === 'object') {
      ({ text, id, authorParticipantId: author } = item as Partial<Record<keyof EventNotice, unknown>>);
    }
    if (typeof text !== 'string' || !text.trim()) return;
    let key = typeof id === 'string' && id.trim() ? id.trim() : `aviso-${index}`;
    if (seen.has(key)) key = `${key}-${index}`;
    seen.add(key);
    out.push({
      id: key,
      text: text.trim(),
      authorParticipantId: typeof author === 'string' && author.trim() ? author.trim() : null,
    });
  });
  return out;
}

/** Limpa o que o organizador digitou antes de gravar (mesmos limites das firestore.rules). */
export function prepareNoticesForSave(notices: readonly EventNotice[]): EventNotice[] {
  return normalizeNotices(notices)
    .map((n) => ({ ...n, id: n.id.slice(0, 40), text: n.text.slice(0, NOTICE_MAX_LENGTH).trim() }))
    .filter((n) => n.text)
    .slice(0, MAX_NOTICES);
}

/** IDs dos autores citados no mural (sem repetição, em ordem estável). */
export function noticeAuthorIds(notices: readonly EventNotice[]): string[] {
  return [...new Set(notices.map((n) => n.authorParticipantId).filter((id): id is string => !!id))].sort();
}

function preferredTone(id: string): number {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % CHAT_TONES;
}

/**
 * Monta as linhas do mural. Cor do nome: fixa por participante (hash do ID);
 * se duas pessoas do mural caírem na mesma cor, a segunda pega a próxima livre,
 * para um "diálogo" entre dois parentes nunca ficar com a mesma cor.
 * Autor removido → vira aviso geral, sem quebrar a tela.
 */
export function buildChat(notices: readonly EventNotice[], people: ReadonlyMap<string, ChatPerson>): ChatMessage[] {
  const tones = new Map<string, number>();
  const used = new Set<number>();
  for (const n of notices) {
    const id = n.authorParticipantId;
    if (!id || tones.has(id) || !people.has(id)) continue;
    let tone = preferredTone(id);
    if (used.size < CHAT_TONES) while (used.has(tone)) tone = (tone + 1) % CHAT_TONES;
    tones.set(id, tone);
    used.add(tone);
  }
  return notices.map((n) => {
    const id = n.authorParticipantId;
    const person = id ? people.get(id) : undefined;
    return {
      id: n.id,
      text: n.text,
      author: id && person ? { id, name: person.name, photo: person.photo, tone: tones.get(id) ?? 0 } : null,
    };
  });
}
