import { Injectable, computed, inject, signal } from '@angular/core';
import { IDLE, MISSING, type Live } from '../../core/data/live';
import type { DrawDoc, EventDoc, InviteDoc } from '../../core/models';
import type { ChatPerson } from '../../core/utils/notices';
import { byName } from '../../core/utils/text';
import { InviteFlow, type Profile } from '../participant/invite-flow';
import { SimulationEngine, type SimPerson } from './simulation-engine';

const ready = <T>(data: T): Live<T> => ({ state: 'ready', data });
const profileOf = (p: SimPerson): Profile => ({ name: p.name, photo: p.photo, gifts: p.gifts });

/**
 * Fluxo do participante alimentado pelo `SimulationEngine` (memória).
 * As telas são EXATAMENTE as do app real: só a fonte de dados muda.
 * "É você?" fica lembrado só nesta memória (nunca no localStorage do aparelho).
 */
@Injectable()
export class SimulatedInviteStore extends InviteFlow {
  private readonly engine = inject(SimulationEngine);
  private readonly confirmedTokens = new Set<string>();

  /** entry = digitando o código · flow = dentro do convite */
  readonly stage = signal<'entry' | 'flow'>('entry');
  readonly notice = signal<string | null>(null);

  private readonly person = computed(() => {
    const token = this.token();
    return token ? this.engine.byToken(token) : null;
  });

  readonly event = computed<Live<EventDoc>>(() => ready(this.engine.event()));

  readonly invite = computed<Live<Pick<InviteDoc, 'viewedRound'>>>(() => {
    if (!this.token()) return IDLE;
    const p = this.person();
    return p ? ready({ viewedRound: p.viewedRound }) : MISSING;
  });

  readonly me = computed<Live<Profile>>(() => {
    if (!this.token()) return IDLE;
    const p = this.person();
    return p ? ready(profileOf(p)) : MISSING;
  });

  readonly draw = computed<Live<DrawDoc>>(() => {
    const token = this.token();
    if (!token || this.engine.event().status !== 'active') return IDLE;
    const d = this.engine.drawOf(token);
    return d ? ready(d) : MISSING;
  });

  readonly receiver = computed<Live<Profile>>(() => {
    const d = this.draw();
    if (d.state !== 'ready' || d.data.round !== this.engine.event().round) return IDLE;
    const p = this.engine.byId(d.data.receiverId);
    return p ? ready(profileOf(p)) : MISSING;
  });

  readonly noticeAuthors = computed<ReadonlyMap<string, ChatPerson>>(
    () => new Map(this.engine.people().map((p) => [p.id, { name: p.name, photo: p.photo }])),
  );

  readonly everyone = computed(() =>
    this.screen() === 'waiting' ? this.engine.people().map((p) => ({ id: p.id, ...profileOf(p) })).sort(byName) : [],
  );

  // ----------------------------------------------------------- navegação
  /** Abre o "link simulado" da pessoa. */
  open(token: string): void {
    this.notice.set(null);
    this.setToken(token);
    this.stage.set('flow');
  }

  /** Mostra a tela do código de 4 números. */
  showEntry(notice: string | null = null): void {
    this.notice.set(notice);
    this.stage.set('entry');
    this.setToken(null);
  }

  /** Esquece confirmações e volta para a entrada (usado ao reiniciar). */
  reset(): void {
    this.confirmedTokens.clear();
    this.showEntry();
  }

  // ------------------------------------------------- ganchos do InviteFlow
  protected wasConfirmed(token: string): boolean {
    return this.confirmedTokens.has(token);
  }

  protected rememberIdentity(token: string): void {
    this.confirmedTokens.add(token);
  }

  protected forgetIdentity(token: string): void {
    this.confirmedTokens.delete(token);
  }

  protected afterRejected(): void {
    this.showEntry('Tudo bem! Digite o seu código abaixo, ou peça o seu link para quem está organizando.');
  }

  protected async recordViewed(token: string, round: number): Promise<void> {
    this.engine.markViewed(token, round);
  }

  goHome(): void {
    this.showEntry();
  }

  retry(): void {
    // A simulação não depende de internet: só recalcula a tela.
    this.setToken(this.token() ?? null);
  }
}
