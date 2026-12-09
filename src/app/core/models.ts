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
  /** "Avisos" da festa: brincadeiras e recados divertidos, um por linha. Opcional (eventos antigos não têm). */
  notices?: string[];
  updatedAt?: Timestamp;
}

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
export const MAX_NOTICES = 10;
export const NOTICE_MAX_LENGTH = 160;
