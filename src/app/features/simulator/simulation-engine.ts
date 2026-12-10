import { Injectable, computed, signal } from '@angular/core';
import { DEFAULT_EVENT, type DrawDoc, type EventDoc } from '../../core/models';
import { runValidatedDraw, type DrawReport } from '../../core/utils/draw-check';
import { normalizeNotices } from '../../core/utils/notices';
import { generateShortCode, generateToken } from '../../core/utils/random';
import { sattoloCycle } from '../../core/utils/sattolo';
import type { DrawKind } from '../../shared/ui/draw-status-card';

/**
 * 🧪 SANDBOX DO SIMULADOR — tudo vive em signals desta instância.
 *
 * Este arquivo não importa nada do Firebase nem do armazenamento do aparelho:
 * não existe caminho para gravar, alterar ou apagar dados reais. Fechar a
 * página (ou "Reiniciar simulação") descarta tudo.
 *
 * Imita as regras do app real: entrar/sair com sorteio ativo pausa o evento,
 * "já sorteou" só vale na rodada atual, e o sorteio passa pela MESMA validação
 * (`runValidatedDraw`) usada no sorteio de verdade.
 */

/** Dados de partida de uma pessoa (sem vínculo com o banco). */
export interface SimSeed {
  name: string;
  photo: string | null;
  gifts: string[];
  /** ID real de quem foi copiado (só para o mural apontar para a pessoa certa na simulação). */
  sourceId?: string;
}

export interface SimPerson extends SimSeed {
  id: string;
  token: string;
  shortCode: string;
  viewedRound: number;
}

export type SimSource = 'fictional' | 'clone';

export type SimEventDetails = Pick<EventDoc, 'title' | 'partyDate' | 'partyPlace' | 'budget' | 'notices'>;

/** 5 personagens natalinos prontos para testar antes de cadastrar a família. */
export const FICTIONAL_CAST: readonly SimSeed[] = [
  { name: 'Papai Noel', photo: null, gifts: ['Botas novas', 'Óculos de leitura', 'Biscoitos caseiros'] },
  { name: 'Mamãe Noel', photo: null, gifts: ['Livro de receitas', 'Avental bordado', 'Chá de canela'] },
  { name: 'Rena Rodolfo', photo: null, gifts: ['Cachecol vermelho', 'Cenouras', 'Sino dourado', 'Lanterna'] },
  { name: 'Duende Bolota', photo: null, gifts: ['Caixa de ferramentas', 'Gorro verde'] },
  { name: 'Boneco de Neve Floquinho', photo: null, gifts: [] },
];

/** Reserva para o botão "Adicionar participante fictício". */
const EXTRA_CAST: readonly SimSeed[] = [
  { name: 'Anjinho Gabriel', photo: null, gifts: ['Harpa de brinquedo', 'Pantufas'] },
  { name: 'Estrela Guia', photo: null, gifts: ['Luminária', 'Mapa das constelações'] },
  { name: 'Biscoito de Gengibre', photo: null, gifts: ['Pote de vidro', 'Glacê colorido', 'Forminhas'] },
  { name: 'Pinheirinho', photo: null, gifts: ['Pisca-pisca', 'Enfeites de vidro'] },
  { name: 'Rena Corisco', photo: null, gifts: ['Tênis de corrida'] },
];

const SIM_EVENT_TITLE = 'Amigo Secreto (simulação)';

@Injectable()
export class SimulationEngine {
  readonly event = signal<EventDoc>({ ...DEFAULT_EVENT, title: SIM_EVENT_TITLE });
  readonly people = signal<readonly SimPerson[]>([]);
  readonly source = signal<SimSource>('fictional');
  readonly lastDraw = signal<{ kind: DrawKind; report: DrawReport } | null>(null);

  /** token → par sorteado (só existe nesta memória). */
  private readonly draws = signal<ReadonlyMap<string, DrawDoc>>(new Map());

  private seeds: readonly SimSeed[] = [];
  private details: SimEventDetails | null = null;
  private seq = 0;
  private extras = 0;

  readonly total = computed(() => this.people().length);
  readonly viewedCount = computed(() => {
    const { status, round } = this.event();
    return status === 'preparing' ? 0 : this.people().filter((p) => round > 0 && p.viewedRound === round).length;
  });

  // ---------------------------------------------------------- preparação
  /** Começa do zero com estas pessoas (fictícias ou copiadas, só em memória). */
  load(source: SimSource, seeds: readonly SimSeed[], details: SimEventDetails | null = null): void {
    this.source.set(source);
    this.seeds = seeds.map((s) => ({ name: s.name, photo: s.photo, gifts: [...s.gifts], sourceId: s.sourceId }));
    this.details = details;
    this.restart();
  }

  /** Volta ao início com a mesma base: sem sorteio, rodada 0, ninguém viu nada. */
  restart(): void {
    this.seq = 0;
    this.extras = 0;
    this.draws.set(new Map());
    this.lastDraw.set(null);
    const used = new Set<string>();
    const people = this.seeds.map((seed) => this.makePerson(seed, used));
    // Mural: autor real → pessoa copiada. Sem correspondência (ex.: elenco fictício),
    // o recado aparece como aviso da organização, igual a um participante removido.
    const simId = new Map(people.filter((p) => p.sourceId).map((p) => [p.sourceId, p.id]));
    const notices = normalizeNotices(this.details?.notices).map((n) => ({
      ...n,
      authorParticipantId: (n.authorParticipantId && simId.get(n.authorParticipantId)) || null,
    }));
    this.event.set({
      ...DEFAULT_EVENT,
      ...(this.details ?? {}),
      notices,
      title: this.details?.title ? `${this.details.title} (simulação)` : SIM_EVENT_TITLE,
    });
    this.people.set(people);
  }

  // ------------------------------------------------ controles do organizador
  /** Iniciar ou refazer: gera → valida → "grava" (na memória). */
  async draw(kind: DrawKind): Promise<DrawReport> {
    const people = this.people();
    const report = await runValidatedDraw({
      total: people.length,
      generate: sattoloCycle,
      persist: async (cycle) => {
        const round = this.event().round + 1;
        const next = new Map<string, DrawDoc>();
        people.forEach((p, i) => next.set(p.token, { receiverId: people[cycle[i]].id, round }));
        this.draws.set(next);
        this.event.update((e) => ({ ...e, status: 'active', round }));
        return round;
      },
    });
    this.lastDraw.set({ kind, report });
    return report;
  }

  pause(): void {
    this.event.update((e) => (e.status === 'active' ? { ...e, status: 'paused' } : e));
  }

  addFictional(): SimPerson {
    const base = EXTRA_CAST[this.extras % EXTRA_CAST.length];
    const lap = Math.floor(this.extras / EXTRA_CAST.length);
    this.extras++;
    const seed = { ...base, gifts: [...base.gifts], name: lap ? `${base.name} ${lap + 1}` : base.name };
    const person = this.makePerson(seed, new Set(this.people().map((p) => p.shortCode)));
    this.people.update((list) => [...list, person]);
    this.pause();
    return person;
  }

  /** Como no app real: apaga a pessoa e o par dela; com sorteio ativo, pausa. */
  remove(id: string): void {
    const person = this.byId(id);
    if (!person) return;
    this.people.update((list) => list.filter((p) => p.id !== id));
    this.draws.update((map) => {
      const next = new Map(map);
      next.delete(person.token);
      return next;
    });
    this.pause();
  }

  // ---------------------------------------------- usados pela visão do participante
  byToken(token: string): SimPerson | null {
    return this.people().find((p) => p.token === token) ?? null;
  }

  byId(id: string): SimPerson | null {
    return this.people().find((p) => p.id === id) ?? null;
  }

  byCode(code: string): SimPerson | null {
    return this.people().find((p) => p.shortCode === code) ?? null;
  }

  drawOf(token: string): DrawDoc | null {
    return this.draws().get(token) ?? null;
  }

  /** Mesmas condições das firestore.rules: só na rodada atual, com sorteio ativo e par existente. */
  markViewed(token: string, round: number): void {
    const event = this.event();
    if (event.status !== 'active' || event.round !== round || this.drawOf(token)?.round !== round) {
      throw new Error('Rodada indisponível');
    }
    this.people.update((list) => list.map((p) => (p.token === token ? { ...p, viewedRound: round } : p)));
  }

  private makePerson(seed: SimSeed, used: Set<string>): SimPerson {
    const shortCode = generateShortCode(used);
    used.add(shortCode);
    return { ...seed, id: `sim-${++this.seq}`, token: `sim-${generateToken(16)}`, shortCode, viewedRound: 0 };
  }
}
