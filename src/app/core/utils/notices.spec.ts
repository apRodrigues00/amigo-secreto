import { describe, expect, it } from 'vitest';
import { MAX_NOTICES, NOTICE_MAX_LENGTH, type EventNotice } from '../models';
import { buildChat, noticeAuthorIds, normalizeNotices, prepareNoticesForSave, type ChatPerson } from './notices';

const people = new Map<string, ChatPerson>([
  ['p1', { name: 'Tio Santinho', photo: 'data:image/webp;base64,AAA' }],
  ['p2', { name: 'Dé', photo: null }],
]);

describe('normalizeNotices (retrocompatível)', () => {
  it('avisos antigos (texto simples) viram avisos gerais', () => {
    expect(normalizeNotices(['Tudo na conta do Piau!!!', 'Importante: banho devidamente tomado'])).toEqual([
      { id: 'aviso-0', text: 'Tudo na conta do Piau!!!', authorParticipantId: null },
      { id: 'aviso-1', text: 'Importante: banho devidamente tomado', authorParticipantId: null },
    ]);
  });

  it('objeto sem autor vira aviso geral; com autor mantém o ID', () => {
    expect(normalizeNotices([{ id: 'a', text: 'Oi' }, { id: 'b', text: 'Eu pago!', authorParticipantId: 'p1' }])).toEqual([
      { id: 'a', text: 'Oi', authorParticipantId: null },
      { id: 'b', text: 'Eu pago!', authorParticipantId: 'p1' },
    ]);
  });

  it('ignora lixo, textos vazios e não quebra com formatos inesperados', () => {
    expect(normalizeNotices(undefined)).toEqual([]);
    expect(normalizeNotices('texto')).toEqual([]);
    expect(normalizeNotices([null, 42, '   ', { text: '' }, { id: 'x' }, { text: 'ok', authorParticipantId: 7 }])).toEqual([
      { id: 'aviso-5', text: 'ok', authorParticipantId: null },
    ]);
  });

  it('IDs repetidos ganham sufixo (o @for precisa de chaves únicas)', () => {
    const ids = normalizeNotices([{ id: 'a', text: '1' }, { id: 'a', text: '2' }]).map((n) => n.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('prepareNoticesForSave', () => {
  it('apara, corta no limite, remove vazios e respeita o máximo de itens', () => {
    const long = 'x'.repeat(NOTICE_MAX_LENGTH + 50);
    const many: EventNotice[] = Array.from({ length: MAX_NOTICES + 3 }, (_, i) => ({
      id: `n${i}`,
      text: i === 0 ? long : i === 1 ? '   ' : ` Recado ${i} `,
      authorParticipantId: i % 2 ? 'p1' : null,
    }));
    const saved = prepareNoticesForSave(many);
    expect(saved).toHaveLength(MAX_NOTICES);
    expect(saved[0].text).toHaveLength(NOTICE_MAX_LENGTH);
    expect(saved[1]).toEqual({ id: 'n2', text: 'Recado 2', authorParticipantId: null });
    expect(saved.every((n) => !('photo' in n))).toBe(true);
  });
});

describe('buildChat', () => {
  const notices: EventNotice[] = [
    { id: '1', text: 'Eu pago a cerveja e lavo a louça!', authorParticipantId: 'p1' },
    { id: '2', text: 'Vou cobrar, hein!', authorParticipantId: 'p2' },
    { id: '3', text: 'Banho devidamente tomado', authorParticipantId: null },
    { id: '4', text: 'Quem saiu do grupo?', authorParticipantId: 'removido' },
  ];

  it('resolve nome e foto pelo ID; aviso geral e autor removido ficam sem autor', () => {
    const chat = buildChat(notices, people);
    expect(chat[0].author).toMatchObject({ id: 'p1', name: 'Tio Santinho', photo: 'data:image/webp;base64,AAA' });
    expect(chat[1].author?.name).toBe('Dé');
    expect(chat[2].author).toBeNull();
    expect(chat[3].author).toBeNull();
    expect(chat[3].text).toBe('Quem saiu do grupo?');
  });

  it('cada participante tem sempre a mesma cor, e duas pessoas não repetem cor', () => {
    const chat = buildChat([...notices, { id: '5', text: 'De novo', authorParticipantId: 'p1' }], people);
    expect(chat[4].author?.tone).toBe(chat[0].author?.tone);
    expect(chat[0].author?.tone).not.toBe(chat[1].author?.tone);
    expect(buildChat(notices, people)[0].author?.tone).toBe(chat[0].author?.tone);
  });

  it('lista os autores sem repetição para buscar só quem aparece no mural', () => {
    expect(noticeAuthorIds([...notices, { id: '6', text: 'x', authorParticipantId: 'p1' }])).toEqual(['p1', 'p2', 'removido']);
  });
});
