import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MIN_PARTICIPANTS } from '../../core/models';
import { copyText } from '../../core/utils/clipboard';
import { readJson, writeJson } from '../../core/utils/storage';
import { normalizeNotices } from '../../core/utils/notices';
import { matchesSearch, normalizeForSearch } from '../../core/utils/text';
import { inviteLink, inviteMessage, whatsappUrl } from '../../core/utils/whatsapp';
import { Avatar } from '../../shared/ui/avatar';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog';
import { DrawStatusCard, type DrawKind } from '../../shared/ui/draw-status-card';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { NoticesChat } from '../../shared/ui/notices-chat';
import { ToastService } from '../../shared/ui/toast';
import { AdminAuth } from './admin-auth';
import { AdminData, type ParticipantRow } from './admin-data';
import { DrawStatusStore } from './draw-status';
import { MissingGifts } from './missing-gifts';

/** Preferência do organizador neste aparelho (não afeta os participantes). */
const HIDE_CODES_KEY = 'amigo-secreto:admin:ocultar-codigos';
/** Quantos presentes aparecem no resumo do card antes do "+N itens". */
const GIFT_PREVIEW = 3;

/**
 * Painel do organizador — ZERO SPOILERS.
 * Mostra apenas: perfis, códigos/links de convite e "já sorteou / ainda não abriu".
 * Nada aqui lê, guarda ou exibe quem tirou quem.
 */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, Icon, Avatar, ConfirmDialog, FocusOnInit, DrawStatusCard, NoticesChat, MissingGifts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen screen-wide" animate.enter="screen-enter">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="screen-title text-left" appFocusOnInit>Painel do organizador</h1>
        <button type="button" class="btn btn-ghost" (click)="logout()">
          <app-icon name="logout" />
          <span>Sair</span>
        </button>
      </div>

      @if (data.failed()) {
        <p class="notice notice-danger" role="alert">
          Não conseguimos carregar os dados. Verifique a internet ou se você entrou com a conta certa.
        </p>
      }

      <!-- Status do último sorteio (só contagens e verificações, nunca pares) -->
      @if (drawStatus.last(); as status) {
        <app-draw-status-card
          animate.enter="screen-enter"
          [report]="status.report"
          [kind]="status.kind"
          (dismissed)="drawStatus.dismiss()"
        />
      }

      <!-- Evento -->
      <div class="card flex flex-col gap-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <p class="font-display text-2xl sm:text-3xl leading-tight">{{ event().title }}</p>
            <p class="text-tinta-suave">
              @if (event().round > 0) {
                Rodada atual do sorteio: <strong class="text-tinta">{{ event().round }}</strong>
              } @else {
                O sorteio ainda não foi iniciado.
              }
            </p>
          </div>
          <span class="status-badge" [attr.data-status]="event().status">{{ statusLabel() }}</span>
        </div>
        @if (event().partyDate || event().partyPlace || event().budget) {
          <ul class="event-info event-info-compact">
            @if (event().partyDate) {
              <li><app-icon name="calendar" /><span>{{ event().partyDate }}</span></li>
            }
            @if (event().partyPlace) {
              <li><app-icon name="pin" /><span>{{ event().partyPlace }}</span></li>
            }
            @if (event().budget) {
              <li><app-icon name="coin" /><span>{{ event().budget }}</span></li>
            }
          </ul>
        }
        <!-- Prévia idêntica ao que a família vê -->
        <app-notices-chat [notices]="notices()" [people]="noticePeople()" />
        <a routerLink="/admin/festa" class="btn btn-secondary">
          <app-icon name="settings" />
          <span>Editar dados da festa</span>
        </a>
      </div>

      <!-- Pausado -->
      @if (event().status === 'paused') {
        <div class="alert-banner" role="alert">
          <span class="alert-banner-icon"><app-icon name="alert" [size]="36" /></span>
          <p class="text-2xl font-bold">O sorteio está pausado</p>
          <p class="text-lg">
            Alguém entrou ou saiu depois do sorteio. Refaça o sorteio para que todos possam descobrir o novo Amigo
            Secreto. Enquanto isso, os participantes veem um aviso de “ajustando o sorteio”.
          </p>
          @if (data.canDraw()) {
            <button type="button" class="btn btn-danger btn-xl w-full" (click)="redoOpen.set(true)">
              <app-icon name="refresh" />
              <span>Refazer sorteio agora</span>
            </button>
          } @else {
            <p class="text-lg font-bold">Adicione participantes: são necessárias pelo menos {{ min }} pessoas.</p>
          }
        </div>
      }

      <!-- Progresso -->
      @if (event().status === 'active') {
        <div class="card flex flex-col gap-3">
          <p class="text-xl">
            Já sortearam: <strong>{{ data.viewedCount() }} de {{ data.total() }}</strong>
          </p>
          <div
            class="progress"
            role="progressbar"
            aria-label="Pessoas que já sortearam"
            [attr.aria-valuenow]="data.viewedCount()"
            aria-valuemin="0"
            [attr.aria-valuemax]="data.total()"
          >
            <span class="progress-fill" [style.width.%]="progress()"></span>
          </div>
          <button type="button" class="btn btn-outline-danger" (click)="redoOpen.set(true)">
            <app-icon name="refresh" />
            <span>Refazer sorteio por completo</span>
          </button>
        </div>
      }

      <!-- Iniciar -->
      @if (event().status === 'preparing') {
        <div class="card flex flex-col gap-3">
          <p class="text-lg">
            Cadastre todo mundo (inclusive você!) e envie os convites. Quando estiver tudo pronto, inicie o sorteio.
          </p>
          <button
            type="button"
            class="btn btn-primary btn-xl"
            [disabled]="!data.canDraw() || data.loading()"
            (click)="startOpen.set(true)"
          >
            <app-icon name="gift" />
            <span>Iniciar sorteio</span>
          </button>
          @if (!data.canDraw() && !data.loading()) {
            <p class="text-tinta-suave">São necessárias pelo menos {{ min }} pessoas para sortear.</p>
          }
        </div>
      }

      <!-- Simulador -->
      <div class="card sim-teaser">
        <div class="flex flex-col gap-1">
          <p class="text-xl font-bold">Quer testar antes?</p>
          <p class="text-tinta-suave">
            Faça um sorteio de mentirinha e veja as telas de cada participante. Nada do sorteio real é alterado.
          </p>
        </div>
        <a routerLink="/admin/simulador" class="btn btn-secondary">
          <app-icon name="flask" />
          <span>Simular sorteio</span>
        </a>
      </div>

      <!-- Lembrete de presentes para o grupo da família -->
      @if (!data.loading() && data.rows().length) {
        <app-missing-gifts [people]="data.rows()" [eventTitle]="event().title" />
      }

      <!-- Participantes -->
      <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
        <h2 class="section-title m-0">Participantes ({{ data.total() }})</h2>
        <a routerLink="/admin/participante/novo" class="btn btn-primary">
          <app-icon name="plus" />
          <span>Adicionar participante</span>
        </a>
      </div>

      @if (data.loading()) {
        <p class="screen-lead" role="status">Carregando participantes…</p>
      } @else if (!data.rows().length) {
        <div class="card text-center">
          <p class="text-xl">Ninguém cadastrado ainda. Toque em “Adicionar participante” para começar. 🎄</p>
        </div>
      } @else {
        <div class="list-toolbar">
          <div class="flex flex-col gap-2 flex-1 min-w-[14rem]">
            <label for="busca-participante" class="field-label">Buscar por nome</label>
            <div class="search-row">
              <span class="search-icon" aria-hidden="true"><app-icon name="search" [size]="22" /></span>
              <input
                #searchBox
                id="busca-participante"
                class="field search-field"
                type="search"
                autocomplete="off"
                enterkeyhint="search"
                placeholder="Ex.: joao"
                [value]="search()"
                (input)="search.set(searchBox.value)"
                (keydown.escape)="clearSearch(searchBox)"
              />
              @if (search()) {
                <button type="button" class="btn btn-ghost" (click)="clearSearch(searchBox)">
                  <app-icon name="x" />
                  <span>Limpar</span>
                </button>
              }
            </div>
          </div>
          <button type="button" class="btn btn-ghost self-end" (click)="toggleCodes()">
            <app-icon [name]="codesHidden() ? 'eye' : 'eyeOff'" />
            <span>{{ codesHidden() ? 'Mostrar códigos' : 'Ocultar códigos' }}</span>
          </button>
        </div>

        <p class="text-sm text-tinta-suave" role="status">
          @if (isFiltering()) {
            Mostrando {{ visibleRows().length }} de {{ data.total() }} participantes
          }
        </p>

        @if (!visibleRows().length) {
          <div class="card text-center flex flex-col items-center gap-3">
            <p class="text-xl">Nenhum participante encontrado para “{{ search().trim() }}”. 🔎</p>
            <p class="text-tinta-suave">Confira a grafia ou busque só por um pedaço do nome.</p>
            <button type="button" class="btn btn-secondary" (click)="clearSearch(searchBox)">
              <app-icon name="x" />
              <span>Limpar busca</span>
            </button>
          </div>
        }

        <ul class="flex flex-col gap-4">
          @for (row of visibleRows(); track row.id) {
            <li class="card participant-card" animate.enter="screen-enter">
              <div class="flex items-center gap-4">
                <app-avatar [name]="row.name" [photo]="row.photo" [size]="56" [sizeSm]="72" [alt]="false" />
                <div class="flex flex-col gap-1 min-w-0">
                  <p class="text-xl font-bold break-words">{{ row.name }}</p>
                  @if (row.shortCode) {
                    <p class="text-tinta-suave text-base">
                      Código:
                      @if (codesHidden()) {
                        <strong class="text-tinta tracking-widest" aria-hidden="true">••••</strong>
                        <span class="sr-only">oculto</span>
                      } @else {
                        <strong class="text-tinta tracking-widest">{{ row.shortCode }}</strong>
                      }
                    </p>
                  }
                  @if (row.gifts.length) {
                    <p class="gifts-mini">
                      <span class="sr-only">Presentes: </span>
                      @for (g of giftsShown(row); track $index) {
                        @if (!$first) {
                          <span class="gifts-mini-sep" aria-hidden="true"> • </span>
                        }
                        <span>{{ g }}</span>
                      }
                      @if (row.gifts.length > giftPreview) {
                        <button
                          type="button"
                          class="gifts-mini-more"
                          [attr.aria-expanded]="isExpanded(row.id)"
                          (click)="toggleGifts(row.id)"
                        >
                          @if (isExpanded(row.id)) {
                            mostrar menos
                          } @else {
                            +{{ row.gifts.length - giftPreview }}
                            {{ row.gifts.length - giftPreview === 1 ? 'item' : 'itens' }}
                          }
                        </button>
                      }
                    </p>
                  } @else {
                    <p class="gifts-mini italic">Sem presentes cadastrados</p>
                  }
                  @if (event().status !== 'preparing') {
                    <span class="chip" [class.chip-done]="row.viewed">
                      <app-icon [name]="row.viewed ? 'check' : 'eyeOff'" [size]="20" />
                      <span>{{ row.viewed ? 'Já sorteou' : 'Ainda não abriu' }}</span>
                    </span>
                  }
                </div>
              </div>
              <div class="participant-actions">
                <button type="button" class="btn btn-whatsapp" (click)="share(row)" [disabled]="!row.token">
                  <app-icon name="whatsapp" />
                  <span>Enviar no WhatsApp</span>
                </button>
                <button type="button" class="btn btn-secondary" (click)="copy(row)" [disabled]="!row.token">
                  <app-icon name="copy" />
                  <span>Copiar link</span>
                </button>
                <a class="btn btn-secondary" [routerLink]="['/admin/participante', row.id]">
                  <app-icon name="edit" />
                  <span>Editar</span>
                </a>
                <button type="button" class="btn btn-ghost-danger" (click)="removing.set(row)">
                  <app-icon name="trash" />
                  <span>Remover</span>
                </button>
              </div>
            </li>
          }
        </ul>
      }

      <p class="privacy-note">
        🔒 Este painel nunca mostra quem tirou quem, nem para você. Para ver o seu Amigo Secreto, use o seu próprio
        link de convite, como todo mundo.
      </p>
    </section>

    <!-- Diálogos -->
    <app-confirm-dialog
      [(open)]="startOpen"
      heading="Iniciar o sorteio?"
      confirmLabel="Sim, iniciar o sorteio"
      confirmIcon="gift"
      icon="gift"
      [busy]="busy()"
      (confirmed)="draw('start')"
    >
      <p>
        O sistema vai sortear agora, em segredo, os <strong>{{ data.total() }} participantes</strong>. Ninguém tira a si
        mesmo.
      </p>
      <p>Depois disso, cada pessoa abre o próprio link e descobre o seu Amigo Secreto.</p>
      <p><strong>Nem você verá quem tirou quem aqui no painel.</strong></p>
    </app-confirm-dialog>

    <app-confirm-dialog
      [(open)]="redoOpen"
      heading="Refazer o sorteio por completo?"
      confirmLabel="Sim, refazer o sorteio"
      confirmIcon="refresh"
      tone="danger"
      [busy]="busy()"
      (confirmed)="draw('redo')"
    >
      <p class="notice notice-danger">
        Já viram o sorteio atual: <strong>{{ data.viewedCount() }} de {{ data.total() }} pessoas</strong>.
      </p>
      <p>
        Um sorteio completamente novo será feito. <strong>Todas as pessoas</strong> precisarão abrir o link de novo
        para descobrir o novo Amigo Secreto. Quem estiver com o site aberto verá um aviso na hora.
      </p>
      <p>Os links e códigos de cada pessoa continuam os mesmos.</p>
    </app-confirm-dialog>

    <app-confirm-dialog
      [open]="!!removing()"
      (openChange)="!$event && removing.set(null)"
      [heading]="'Remover ' + (removing()?.name ?? '') + '?'"
      confirmLabel="Sim, remover"
      confirmIcon="trash"
      tone="danger"
      icon="trash"
      [busy]="busy()"
      (confirmed)="remove()"
    >
      <p>A pessoa sai do Amigo Secreto e o link dela deixa de funcionar.</p>
      @if (event().status !== 'preparing') {
        <p class="notice notice-danger">
          <strong>Atenção:</strong> o sorteio já começou. Ao remover, ele ficará <strong>pausado</strong> e você
          precisará <strong>refazer o sorteio</strong> para todos.
        </p>
      }
    </app-confirm-dialog>
  `,
})
export class Dashboard {
  protected readonly data = inject(AdminData);
  private readonly auth = inject(AdminAuth);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly min = MIN_PARTICIPANTS;
  protected readonly event = this.data.event;
  protected readonly notices = computed(() => normalizeNotices(this.event().notices));
  protected readonly noticePeople = computed(
    () => new Map(this.data.rows().map((r) => [r.id, { name: r.name, photo: r.photo }])),
  );
  protected readonly startOpen = signal(false);
  protected readonly redoOpen = signal(false);
  protected readonly removing = signal<ParticipantRow | null>(null);
  protected readonly busy = signal(false);

  protected readonly drawStatus = inject(DrawStatusStore);

  // ----------------------------------------------------------------- busca
  protected readonly search = signal('');
  protected readonly isFiltering = computed(() => normalizeForSearch(this.search()) !== '');
  protected readonly visibleRows = computed(() => {
    const q = this.search();
    return this.isFiltering() ? this.data.rows().filter((r) => matchesSearch(r.name, q)) : this.data.rows();
  });

  // --------------------------------------------------- códigos ocultos
  protected readonly codesHidden = signal<boolean>(readJson<boolean>(HIDE_CODES_KEY, false));

  // ------------------------------------------------- presentes (resumo)
  protected readonly giftPreview = GIFT_PREVIEW;
  private readonly expandedGifts = signal<ReadonlySet<string>>(new Set());

  protected readonly progress = computed(() =>
    this.data.total() ? Math.round((this.data.viewedCount() / this.data.total()) * 100) : 0,
  );
  protected readonly statusLabel = computed(() => {
    switch (this.event().status) {
      case 'active':
        return 'Sorteio liberado';
      case 'paused':
        return 'Pausado';
      default:
        return 'Preparando';
    }
  });

  constructor() {
    let created = false;
    effect(() => {
      if (this.data.eventMissing() && !created) {
        created = true;
        void this.data.ensureEvent().catch(() => (created = false));
      }
    });
    effect(() => {
      if (this.auth.user() === null) void this.router.navigateByUrl('/admin/entrar');
    });
  }

  protected clearSearch(box: HTMLInputElement): void {
    this.search.set('');
    box.value = '';
    box.focus();
  }

  protected toggleCodes(): void {
    const next = !this.codesHidden();
    this.codesHidden.set(next);
    writeJson(HIDE_CODES_KEY, next);
  }

  protected isExpanded(id: string): boolean {
    return this.expandedGifts().has(id);
  }

  protected giftsShown(row: ParticipantRow): string[] {
    return this.isExpanded(row.id) ? row.gifts : row.gifts.slice(0, GIFT_PREVIEW);
  }

  protected toggleGifts(id: string): void {
    this.expandedGifts.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** Gera → valida → grava. O resultado é só um relatório agregado (sem pares). */
  protected async draw(kind: DrawKind): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const report = await this.data.drawNewRound();
      this.drawStatus.record({ kind, report });
      this.startOpen.set(false);
      this.redoOpen.set(false);
      if (report.ok) {
        this.toast.show(
          kind === 'start'
            ? 'Sorteio liberado! Agora cada pessoa pode abrir o seu link. 🎁'
            : `Sorteio refeito (rodada ${report.round}). Todos foram avisados. 🎁`,
        );
      } else {
        this.toast.show('O sorteio não foi salvo. Veja o motivo no topo do painel.', 'error', 6000);
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const row = this.removing();
    if (!row || this.busy()) return;
    this.busy.set(true);
    try {
      await this.data.removeParticipant(row);
      this.removing.set(null);
      this.toast.show(`${row.name} foi removido(a).`);
    } catch {
      this.toast.show('Não foi possível remover. Tente de novo.', 'error');
    } finally {
      this.busy.set(false);
    }
  }

  protected share(row: ParticipantRow): void {
    if (!row.token || !row.shortCode) return;
    const message = inviteMessage({
      name: row.name,
      origin: location.origin,
      token: row.token,
      shortCode: row.shortCode,
      event: this.event(),
    });
    window.open(whatsappUrl(message), '_blank', 'noopener');
  }

  protected async copy(row: ParticipantRow): Promise<void> {
    if (!row.token) return;
    const ok = await copyText(inviteLink(location.origin, row.token));
    this.toast.show(ok ? `Link de ${row.name} copiado!` : 'Não foi possível copiar o link.', ok ? 'success' : 'error');
  }

  /** O efeito do construtor leva para /admin/entrar quando a sessão termina. */
  protected async logout(): Promise<void> {
    await this.auth.signOut();
  }
}
