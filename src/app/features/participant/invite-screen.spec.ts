import type { Live } from '../../core/data/live';
import type { DrawDoc, EventDoc, InviteDoc, ParticipantDoc } from '../../core/models';
import { computeScreen, type ScreenInput } from './invite-screen';

const ready = <T>(data: T): Live<T> => ({ state: 'ready', data });
const missing: Live<never> = { state: 'missing' };
const loading: Live<never> = { state: 'loading' };
const idle: Live<never> = { state: 'idle' };
const slow: Live<never> = { state: 'loading', slow: true };

const person = (name: string): ParticipantDoc => ({ name, photo: null, gifts: [], createdAt: null as never });
const event = (status: EventDoc['status'], round: number): EventDoc => ({
  status,
  round,
  title: 'Natal',
  partyDate: '',
  partyPlace: '',
  budget: '',
});
const invite = (viewedRound: number): InviteDoc => ({ participantId: 'me', shortCode: '1234', viewedRound, viewedAt: null });

function base(overrides: Partial<ScreenInput> = {}): ScreenInput {
  return {
    hasToken: true,
    invite: ready(invite(0)),
    me: ready(person('Ana')),
    event: ready(event('active', 1)),
    draw: ready<DrawDoc>({ receiverId: 'bia', round: 1 }),
    receiver: ready(person('Bia')),
    confirmed: true,
    revealing: false,
    ackRound: null,
    ...overrides,
  };
}

describe('computeScreen (máquina de estados do participante)', () => {
  it('token ausente ou inválido → não encontrado', () => {
    expect(computeScreen(base({ hasToken: false })).screen).toBe('not-found');
    expect(computeScreen(base({ invite: missing })).screen).toBe('not-found');
  });

  it('participante removido → não encontrado (sem erro)', () => {
    expect(computeScreen(base({ me: missing })).screen).toBe('not-found');
  });

  it('carregando enquanto o convite chega', () => {
    expect(computeScreen(base({ invite: loading })).screen).toBe('loading');
  });

  it('pede confirmação de identidade antes de tudo', () => {
    expect(computeScreen(base({ confirmed: false })).screen).toBe('confirm');
  });

  it('aguardando quando o sorteio não começou (ou evento ainda não existe)', () => {
    expect(computeScreen(base({ event: ready(event('preparing', 0)), draw: idle, receiver: idle }))).toEqual({
      screen: 'waiting',
      waitingReason: 'preparing',
    });
    expect(computeScreen(base({ event: missing, draw: idle, receiver: idle })).waitingReason).toBe('preparing');
  });

  it('pausado → "ajustando o sorteio"', () => {
    expect(computeScreen(base({ event: ready(event('paused', 1)), draw: idle, receiver: idle }))).toEqual({
      screen: 'waiting',
      waitingReason: 'adjusting',
    });
  });

  it('pronto para sortear', () => {
    expect(computeScreen(base()).screen).toBe('ready');
  });

  it('durante a animação fica em "reveal", mesmo após registrar que viu', () => {
    expect(computeScreen(base({ revealing: true, invite: ready(invite(1)) })).screen).toBe('reveal');
  });

  it('já viu a rodada atual → resultado', () => {
    expect(computeScreen(base({ invite: ready(invite(1)) })).screen).toBe('result');
  });

  it('sorteio refeito depois de ter visto → alerta, e depois de confirmar → pronto', () => {
    const redone = base({
      event: ready(event('active', 2)),
      draw: ready<DrawDoc>({ receiverId: 'caio', round: 2 }),
      invite: ready(invite(1)),
    });
    expect(computeScreen(redone).screen).toBe('redrawn');
    expect(computeScreen({ ...redone, ackRound: 2 }).screen).toBe('ready');
  });

  it('refeito antes de a pessoa ter visto → vai direto para pronto (sem alerta)', () => {
    expect(
      computeScreen(base({ event: ready(event('active', 2)), draw: ready<DrawDoc>({ receiverId: 'x', round: 2 }) }))
        .screen,
    ).toBe('ready');
  });

  it('AMIGO SECRETO REMOVIDO (receiver sumiu) → ajustando, nunca quebra', () => {
    expect(computeScreen(base({ receiver: missing }))).toEqual({ screen: 'waiting', waitingReason: 'adjusting' });
    expect(computeScreen(base({ receiver: missing, invite: ready(invite(1)) })).screen).toBe('waiting');
  });

  it('par de outra rodada ou inexistente → ajustando', () => {
    expect(computeScreen(base({ draw: ready<DrawDoc>({ receiverId: 'bia', round: 0 }) })).waitingReason).toBe(
      'adjusting',
    );
    expect(computeScreen(base({ draw: missing })).waitingReason).toBe('adjusting');
  });

  it('internet fraca: o que ainda não foi confirmado demora → aviso "sem internet", nunca "não encontrado"', () => {
    // "não existe" só no cache vira 'loading' no liveDoc; se demorar demais, 'slow'
    expect(computeScreen(base({ invite: loading })).screen).toBe('loading');
    expect(computeScreen(base({ invite: slow })).screen).toBe('offline');
    expect(computeScreen(base({ me: slow })).screen).toBe('offline');
    expect(computeScreen(base({ event: slow })).screen).toBe('offline');
    expect(computeScreen(base({ draw: slow })).screen).toBe('offline');
    expect(computeScreen(base({ receiver: slow })).screen).toBe('offline');
  });

  it('servidor confirmou que não existe → "não encontrado"/"ajustando" na hora', () => {
    expect(computeScreen(base({ invite: missing })).screen).toBe('not-found');
    expect(computeScreen(base({ draw: missing })).waitingReason).toBe('adjusting');
  });

  it('erros de rede → tela de erro', () => {
    expect(computeScreen(base({ event: { state: 'error', error: new Error('x') } })).screen).toBe('error');
    expect(computeScreen(base({ draw: { state: 'error', error: new Error('x') } })).screen).toBe('error');
  });
});
