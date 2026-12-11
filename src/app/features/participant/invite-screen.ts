import { isSlow, type Live } from '../../core/data/live';
import type { DrawDoc, EventDoc, InviteDoc, ParticipantDoc } from '../../core/models';

export type InviteScreen =
  | 'loading'
  /** carregando há tempo demais: internet fraca ou sem sinal (o listener segue vivo) */
  | 'offline'
  | 'not-found'
  | 'error'
  | 'confirm'
  | 'waiting'
  | 'redrawn'
  | 'ready'
  | 'reveal'
  | 'result';

/** preparing = sorteio ainda não começou · adjusting = pausado / alguém entrou ou saiu */
export type WaitingReason = 'preparing' | 'adjusting';

export interface ScreenInput {
  hasToken: boolean;
  invite: Live<Pick<InviteDoc, 'viewedRound'>>;
  /** só importa se existe/carregou: o conteúdo do perfil não muda a tela */
  me: Live<Pick<ParticipantDoc, 'name'>>;
  event: Live<EventDoc>;
  draw: Live<DrawDoc>;
  receiver: Live<Pick<ParticipantDoc, 'name'>>;
  confirmed: boolean;
  revealing: boolean;
  /** rodada em que a pessoa já tocou em "Sortear meu novo Amigo Secreto" */
  ackRound: number | null;
}

export interface ScreenView {
  screen: InviteScreen;
  waitingReason: WaitingReason | null;
}

const view = (screen: InviteScreen): ScreenView => ({ screen, waitingReason: null });
/** Ainda esperando um dado: "carregando" ou, se demorar demais, aviso de internet fraca. */
const pending = (live: Live<unknown>): ScreenView => view(isSlow(live) ? 'offline' : 'loading');
const waiting = (reason: WaitingReason): ScreenView => ({ screen: 'waiting', waitingReason: reason });

/**
 * Máquina de estados do participante (função pura, testável).
 * Robusta a dados que somem no meio do caminho: se o amigo secreto for removido
 * (receiver 'missing') ou o par for de outra rodada, mostra "ajustando" em vez de quebrar.
 */
export function computeScreen(i: ScreenInput): ScreenView {
  if (!i.hasToken) return view('not-found');

  const inv = i.invite;
  if (inv.state === 'error') return view('error');
  if (inv.state === 'missing') return view('not-found');
  if (inv.state !== 'ready') return pending(inv);

  const me = i.me;
  if (me.state === 'error') return view('error');
  if (me.state === 'missing') return view('not-found');
  if (me.state !== 'ready') return pending(me);

  if (!i.confirmed) return view('confirm');

  const ev = i.event;
  if (ev.state === 'error') return view('error');
  if (ev.state === 'loading' || ev.state === 'idle') return pending(ev);
  const event = ev.state === 'ready' ? ev.data : null;
  if (!event || event.status === 'preparing') return waiting('preparing');
  if (event.status === 'paused') return waiting('adjusting');

  const draw = i.draw;
  if (draw.state === 'error') return view('error');
  if (draw.state === 'missing') return waiting('adjusting');
  if (draw.state !== 'ready') return pending(draw);
  if (draw.data.round !== event.round) return waiting('adjusting');

  const receiver = i.receiver;
  if (receiver.state === 'missing') return waiting('adjusting');
  if (receiver.state === 'error') return view('error');
  if (receiver.state !== 'ready') return pending(receiver);

  if (i.revealing) return view('reveal');

  const viewed = inv.data.viewedRound;
  if (viewed === event.round) return view('result');
  if (viewed > 0 && viewed < event.round && i.ackRound !== event.round) return view('redrawn');
  return view('ready');
}
