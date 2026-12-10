import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MIN_PARTICIPANTS, type EventStatus } from '../../core/models';
import { SoundService } from '../../core/ui/sound.service';
import { Avatar } from '../../shared/ui/avatar';
import { DrawStatusCard, type DrawKind } from '../../shared/ui/draw-status-card';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { AdminData } from '../admin/admin-data';
import { CodeForm, type CodeLookup } from '../participant/code-form';
import { InviteFlow } from '../participant/invite-flow';
import { InviteFlowView } from '../participant/invite-flow-view';
import { SandboxSoundService } from './sandbox-sound';
import { SimulatedInviteStore } from './simulated-invite.store';
import { FICTIONAL_CAST, SimulationEngine, type SimEventDetails, type SimPerson } from './simulation-engine';

const STATUS_LABEL: Readonly<Record<EventStatus, string>> = {
  preparing: 'Preparando',
  active: 'Sorteio liberado',
  paused: 'Pausado',
};

/**
 * /admin/simulador — testa o fluxo completo SEM tocar em nada real.
 *
 * Tudo fica no `SimulationEngine` (memória desta página). Do painel real ele só
 * LÊ nome, foto e presentes (para "copiar participantes") e os dados da festa.
 * As telas do participante são os componentes reais, com o `InviteFlow`
 * trocado pelo `SimulatedInviteStore` e o som trocado por um que não salva nada.
 */
@Component({
  selector: 'app-simulator-page',
  imports: [RouterLink, Icon, Avatar, FocusOnInit, DrawStatusCard, CodeForm, InviteFlowView],
  providers: [
    SimulationEngine,
    SimulatedInviteStore,
    { provide: InviteFlow, useExisting: SimulatedInviteStore },
    { provide: SoundService, useClass: SandboxSoundService },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sim-banner" role="region" aria-label="Aviso do modo simulação">
      <span class="sim-banner-text">
        <app-icon name="flask" />
        <span><strong>MODO SIMULAÇÃO</strong> — Nenhum dado real será alterado</span>
      </span>
      <a routerLink="/admin" class="btn sim-banner-exit">
        <app-icon name="arrowLeft" />
        <span>Sair do simulador</span>
      </a>
    </div>

    <section class="screen sim-page" animate.enter="screen-enter">
      <div class="flex flex-col gap-2">
        <h1 class="screen-title text-left" appFocusOnInit>Simulador do sorteio</h1>
        <p class="screen-lead">
          Teste o Amigo Secreto do começo ao fim. Tudo acontece só nesta página: nada é gravado no banco, ninguém
          recebe aviso e o sorteio de verdade continua igual.
        </p>
      </div>

      <!-- 1. Base -->
      <div class="card flex flex-col gap-4">
        <h2 class="section-title m-0">1. Quem participa da simulação</h2>
        <p class="text-lg">
          Agora:
          <strong>{{ engine.source() === 'clone' ? 'cópia dos participantes atuais' : 'personagens fictícios' }}</strong>
          ({{ engine.total() }} {{ engine.total() === 1 ? 'pessoa' : 'pessoas' }}).
        </p>
        <div class="sim-actions">
          <button type="button" class="btn btn-secondary" (click)="useFictional()">
            <app-icon name="star" />
            <span>Usar personagens fictícios</span>
          </button>
          <button type="button" class="btn btn-secondary" [disabled]="!canClone()" (click)="cloneReal()">
            <app-icon name="users" />
            <span>
              @if (admin.loading()) {
                Carregando participantes…
              } @else {
                Copiar participantes atuais ({{ admin.total() }})
              }
            </span>
          </button>
        </div>
        <p class="text-sm text-tinta-suave">
          A cópia usa só nome, foto e presentes, guardados apenas na memória desta página. Os códigos e o sorteio da
          simulação são inventados agora e não têm relação com os reais.
        </p>
        <button type="button" class="btn btn-ghost" (click)="restart()">
          <app-icon name="refresh" />
          <span>Reiniciar simulação</span>
        </button>
      </div>

      <!-- 2. Organizador -->
      <div class="card flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="section-title m-0">2. Painel do organizador (simulado)</h2>
          <span class="status-badge" [attr.data-status]="engine.event().status">{{ statusLabel() }}</span>
        </div>
        <p class="text-lg">
          @if (engine.event().round > 0) {
            Rodada simulada: <strong>{{ engine.event().round }}</strong> · Já sortearam:
            <strong>{{ engine.viewedCount() }} de {{ engine.total() }}</strong>
          } @else {
            O sorteio simulado ainda não foi iniciado.
          }
        </p>

        <div class="sim-actions">
          @switch (engine.event().status) {
            @case ('preparing') {
              <button type="button" class="btn btn-primary" [disabled]="!canDraw()" (click)="draw('start')">
                <app-icon name="gift" />
                <span>Iniciar sorteio simulado</span>
              </button>
            }
            @case ('active') {
              <button type="button" class="btn btn-secondary" (click)="engine.pause()">
                <app-icon name="pause" />
                <span>Pausar sorteio</span>
              </button>
              <button type="button" class="btn btn-outline-danger" [disabled]="!canDraw()" (click)="draw('redo')">
                <app-icon name="refresh" />
                <span>Refazer sorteio</span>
              </button>
            }
            @case ('paused') {
              <button type="button" class="btn btn-danger" [disabled]="!canDraw()" (click)="draw('redo')">
                <app-icon name="refresh" />
                <span>Refazer sorteio</span>
              </button>
            }
          }
          <button type="button" class="btn btn-secondary" (click)="addFictional()">
            <app-icon name="plus" />
            <span>Adicionar participante fictício</span>
          </button>
        </div>
        @if (!canDraw()) {
          <p class="text-tinta-suave">São necessárias pelo menos {{ min }} pessoas para sortear.</p>
        }

        @if (engine.lastDraw(); as last) {
          <app-draw-status-card
            [report]="last.report"
            [kind]="last.kind"
            [simulated]="true"
            (dismissed)="engine.lastDraw.set(null)"
          />
        }

        @if (engine.people().length) {
          <ul class="sim-people" aria-label="Participantes da simulação">
            @for (p of engine.people(); track p.id) {
              <li class="sim-person" [class.is-viewing]="p.id === selectedId()">
                <app-avatar [name]="p.name" [photo]="p.photo" [size]="52" [alt]="false" />
                <div class="flex flex-col min-w-0 flex-1">
                  <span class="font-bold break-words">{{ p.name }}</span>
                  <span class="text-sm text-tinta-suave">
                    Código simulado: <strong class="text-tinta tracking-widest">{{ p.shortCode }}</strong>
                    @if (engine.event().status !== 'preparing') {
                      · {{ viewed(p) ? 'Já sorteou' : 'Ainda não abriu' }}
                    }
                  </span>
                </div>
                <div class="sim-person-actions">
                  <button type="button" class="btn btn-secondary btn-compact" (click)="viewAs(p)">
                    <app-icon name="eye" [size]="20" />
                    <span>Ver como</span>
                  </button>
                  <button type="button" class="btn btn-ghost-danger btn-compact" (click)="remove(p)">
                    <app-icon name="trash" [size]="20" />
                    <span>Remover</span>
                  </button>
                </div>
              </li>
            }
          </ul>
        } @else {
          <p class="notice">Ninguém na simulação. Adicione participantes fictícios ou reinicie.</p>
        }
      </div>

      <!-- 3. Participante -->
      <div class="card flex flex-col gap-4">
        <h2 class="section-title m-0">3. Ver como participante</h2>
        @if (engine.people().length) {
          <div class="flex flex-col gap-2">
            <label for="sim-pessoa" class="field-label">Escolha a pessoa</label>
            <select #picker id="sim-pessoa" class="field" (change)="picked.set(picker.value)">
              @for (p of engine.people(); track p.id) {
                <option [value]="p.id" [selected]="p.id === selectedId()">{{ p.name }} — código {{ p.shortCode }}</option>
              }
            </select>
          </div>
          <div class="sim-actions">
            <button type="button" class="btn btn-primary" (click)="openLink()">
              <app-icon name="play" />
              <span>Abrir link simulado</span>
            </button>
            <button type="button" class="btn btn-secondary" (click)="enterByCode()">
              <app-icon name="home" />
              <span>Entrar pelo código</span>
            </button>
          </div>
        } @else {
          <p class="text-tinta-suave">Adicione alguém à simulação para ver as telas do participante.</p>
        }
      </div>

      <div #device class="sim-device" role="region" aria-label="Tela do participante (simulação)">
        <p class="sim-device-bar">
          <app-icon name="flask" [size]="18" />
          <span>Celular simulado{{ viewingName() ? ' · ' + viewingName() : '' }}</span>
        </p>
        <div class="sim-device-screen">
          @if (store.stage() === 'entry') {
            <div class="screen">
              @if (store.notice(); as notice) {
                <p class="notice" role="status">{{ notice }}</p>
              }
              <app-code-form
                fieldId="sim-codigo"
                hint="Simulação: use um dos códigos simulados da lista acima."
                [lookup]="findCode"
              />
            </div>
          } @else {
            <app-invite-flow />
          }
        </div>
      </div>
    </section>
  `,
})
export class SimulatorPage {
  protected readonly engine = inject(SimulationEngine);
  protected readonly store = inject(SimulatedInviteStore);
  /** Somente leitura: nome, foto e presentes para "copiar participantes". */
  protected readonly admin = inject(AdminData);
  private readonly device = viewChild.required<ElementRef<HTMLElement>>('device');

  protected readonly min = MIN_PARTICIPANTS;
  protected readonly picked = signal<string | null>(null);

  /** Pessoa escolhida no seletor (cai para a primeira se a escolhida sair). */
  protected readonly selectedId = computed(
    () => {
      const people = this.engine.people();
      const id = this.picked();
      return people.some((p) => p.id === id) ? id : (people[0]?.id ?? null);
    },
    { equal: Object.is },
  );

  protected readonly canDraw = computed(() => this.engine.total() >= MIN_PARTICIPANTS);
  protected readonly canClone = computed(() => !this.admin.loading() && this.admin.total() > 0);
  protected readonly statusLabel = computed(() => STATUS_LABEL[this.engine.event().status]);
  protected readonly viewingName = computed(() => {
    const token = this.store.token();
    return this.store.stage() === 'flow' && token ? (this.engine.byToken(token)?.name ?? null) : null;
  });

  constructor() {
    this.engine.load('fictional', FICTIONAL_CAST, this.eventDetails());
  }

  // ------------------------------------------------------------- base
  protected useFictional(): void {
    this.engine.load('fictional', FICTIONAL_CAST, this.eventDetails());
    this.store.reset();
  }

  protected cloneReal(): void {
    const seeds = this.admin.rows().map((r) => ({ name: r.name, photo: r.photo, gifts: [...r.gifts], sourceId: r.id }));
    this.engine.load('clone', seeds, this.eventDetails());
    this.store.reset();
  }

  protected restart(): void {
    this.engine.restart();
    this.store.reset();
  }

  // ------------------------------------------------------ organizador
  protected async draw(kind: DrawKind): Promise<void> {
    await this.engine.draw(kind);
  }

  protected addFictional(): void {
    this.engine.addFictional();
  }

  protected remove(p: SimPerson): void {
    this.engine.remove(p.id);
  }

  protected viewed(p: SimPerson): boolean {
    const { round } = this.engine.event();
    return round > 0 && p.viewedRound === round;
  }

  // ----------------------------------------------------- participante
  protected viewAs(p: SimPerson): void {
    this.picked.set(p.id);
    this.store.open(p.token);
    this.showDevice();
  }

  protected openLink(): void {
    const person = this.selected();
    if (!person) return;
    this.store.open(person.token);
    this.showDevice();
  }

  protected enterByCode(): void {
    this.store.showEntry();
    this.showDevice();
  }

  protected readonly findCode: CodeLookup = async (code) => {
    const person = this.engine.byCode(code);
    if (!person) return false;
    this.picked.set(person.id);
    this.store.open(person.token);
    return true;
  };

  private selected(): SimPerson | null {
    const id = this.selectedId();
    return id ? this.engine.byId(id) : null;
  }

  private showDevice(): void {
    this.device().nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private eventDetails(): SimEventDetails {
    const { title, partyDate, partyPlace, budget, notices } = this.admin.event();
    return { title, partyDate, partyPlace, budget, notices };
  }
}
