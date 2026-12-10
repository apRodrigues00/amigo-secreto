import type { Timestamp } from 'firebase/firestore';

/** preparing = antes do 1º sorteio · active = liberado · paused = alguém entrou/saiu, precisa refazer */
export type EventStatus = 'preparing' | 'active' | 'paused';

export interface EventDoc {
  status: EventStatus;
  round: number;
  title: string;
  partyDate: string;
  partyPlace: string;
  budget: string;
  /**
   * Mural da festa (chat da família): recados e brincadeiras.
   * Opcional (eventos antigos não têm) e pode conter o formato antigo (texto simples):
   * leia SEMPRE com `normalizeNotices` (core/utils/notices.ts).
   */
  notices?: StoredNotice[];
  updatedAt?: Timestamp;
}

/**
 * Um recado do mural. Guarda só o ID do autor: nome e foto vêm de `participants`
 * (nunca copiar a foto Base64 para cá — limite de 1 MB do documento).
 */
export interface EventNotice {
  id: string;
  text: string;
  /** null = aviso geral da organização / Papai Noel. */
  authorParticipantId: string | null;
}

/** Como pode estar gravado: os primeiros avisos eram só texto. */
export type StoredNotice = EventNotice | string;

export interface ParticipantDoc {
  name: string;
  /** data URL (webp/jpeg) em Base64, ~20–40 KB, ou null */
  photo: string | null;
  gifts: string[];
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}

/** invites/{token} — sem nenhuma informação de quem tirou quem. */
export interface InviteDoc {
  participantId: string;
  shortCode: string;
  viewedRound: number;
  viewedAt: Timestamp | null;
}

/** codes/{1234} */
export interface CodeDoc {
  token: string;
}

/** draws/{token} — lido SOMENTE pelo fluxo do participante (instância sem Auth). */
export interface DrawDoc {
  receiverId: string;
  round: number;
}

export type WithId<T> = T & { id: string };

export const DEFAULT_EVENT: EventDoc = {
  status: 'preparing',
  round: 0,
  title: 'Amigo Secreto de Natal',
  partyDate: '',
  partyPlace: '',
  budget: '',
  notices: [],
};

export const MIN_PARTICIPANTS = 3;
export const MAX_GIFTS = 20;
/** Teto das firestore.rules (validação item a item cabe no limite de expressões). */
export const MAX_NOTICES = 15;
export const NOTICE_MAX_LENGTH = 200;
