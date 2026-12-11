import { computed, signal, type Signal } from '@angular/core';
import { dataOf, type Live } from '../../core/data/live';
import type { DrawDoc, EventDoc, InviteDoc, ParticipantDoc } from '../../core/models';
import { normalizeNotices, type ChatPerson } from '../../core/utils/notices';
import { computeScreen, type ScreenView } from './invite-screen';

/** O que as telas do participante mostram de uma pessoa. */
export type Profile = Pick<ParticipantDoc, 'name' | 'photo' | 'gifts'>;

/**
 * Contrato do fluxo do participante, injetado por TODAS as telas
 * (confirmar identidade, espera, alerta de refeito, presente e resultado).
 *
 * - `InviteStore`: implementação real (Firestore sem Auth, localStorage).
 * - `SimulatedInviteStore`: implementação do simulador (só memória).
 *
 * Aqui fica o estado local da tela e a máquina de estados; as subclasses
 * só dizem de onde vêm os dados e onde registrar "já sorteou".
 */
export abstract class InviteFlow {
  /** undefined = ainda não recebeu o token (mostra "carregando"). */
  readonly token = signal<string | null | undefined>(undefined);
  readonly confirmed = signal(false);
  readonly revealing = signal(false);
  /** true logo após a animação: o resultado aparece já visível. Ao voltar depois, começa escondido. */
  readonly justRevealed = signal(false);
  protected readonly ackRound = signal<number | null>(null);

  // --------------------------------------------- fontes de dados (subclasses)
  abstract readonly event: Signal<Live<EventDoc>>;
  abstract readonly invite: Signal<Live<Pick<InviteDoc, 'viewedRound'>>>;
  abstract readonly me: Signal<Live<Profile>>;
  abstract readonly draw: Signal<Live<DrawDoc>>;
  abstract readonly receiver: Signal<Live<Profile>>;
  /** "Quem vai participar" (tela de espera), já em ordem alfabética. */
  abstract readonly everyone: Signal<readonly (Profile & { id: string })[]>;
  /** Nome e foto de quem escreveu no mural (só os autores citados; sem leituras extras). */
  abstract readonly noticeAuthors: Signal<ReadonlyMap<string, ChatPerson>>;

  protected abstract wasConfirmed(token: string): boolean;
  protected abstract rememberIdentity(token: string, me: Profile): void;
  protected abstract forgetIdentity(token: string): void;
  /** "Não sou eu": para onde a pessoa vai depois. */
  protected abstract afterRejected(): void;
  protected abstract recordViewed(token: string, round: number): Promise<void>;
  /** Botão "Digitar meu código" da tela de convite não encontrado. */
  abstract goHome(): void;
  /** Botão "Tentar de novo" das telas de erro e de internet fraca. */
  abstract retry(): void;

  // ------------------------------------------------------- estado derivado
  readonly eventData = computed(() => dataOf(this.event()));
  readonly meData = computed(() => dataOf(this.me()));
  readonly receiverData = computed(() => dataOf(this.receiver()));
  /** Mural da festa já no formato novo (avisos antigos em texto viram avisos gerais). */
  readonly notices = computed(() => normalizeNotices(this.eventData()?.notices));

  readonly view = computed<ScreenView>(() =>
    this.token() === undefined
      ? { screen: 'loading', waitingReason: null }
      : computeScreen({
          hasToken: !!this.token(),
          invite: this.invite(),
          me: this.me(),
          event: this.event(),
          draw: this.draw(),
          receiver: this.receiver(),
          confirmed: this.confirmed(),
          revealing: this.revealing(),
          ackRound: this.ackRound(),
        }),
  );
  readonly screen = computed(() => this.view().screen);

  // ------------------------------------------------------------------ ações
  setToken(token: string | null): void {
    this.token.set(token);
    this.confirmed.set(!!token && this.wasConfirmed(token));
    this.revealing.set(false);
    this.justRevealed.set(false);
    this.ackRound.set(null);
  }

  confirmIdentity(): void {
    const token = this.token();
    const me = this.meData();
    if (!token || !me) return;
    this.rememberIdentity(token, me);
    this.confirmed.set(true);
  }

  rejectIdentity(): void {
    const token = this.token();
    if (token) this.forgetIdentity(token);
    this.confirmed.set(false);
    this.afterRejected();
  }

  ackRedraw(): void {
    this.ackRound.set(this.eventData()?.round ?? null);
  }

  /** Começa a revelação e registra "já sorteou" na rodada atual. */
  async startReveal(): Promise<void> {
    const token = this.token();
    const round = this.eventData()?.round;
    if (!token || !round) return;
    this.justRevealed.set(false);
    this.revealing.set(true);
    try {
      await this.recordViewed(token, round);
    } catch {
      // Ex.: o admin pausou no mesmo instante. A tela se ajusta sozinha.
    }
  }

  finishReveal(): void {
    if (!this.revealing()) return;
    this.revealing.set(false);
    this.justRevealed.set(true);
  }

  cancelReveal(): void {
    this.revealing.set(false);
  }
}
