import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { TutorialContext } from './core/ui/tutorial-context';
import { Tutorial } from './features/tutorial/tutorial';
import { Garland } from './shared/ui/garland';
import { Snow } from './shared/ui/snow';
import { Toasts } from './shared/ui/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, Snow, Garland, Toasts, Tutorial],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-snow />
    <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
    <header class="site-header">
      <app-garland />
      <div class="site-header-row" [class.has-help]="showHelp()">
        <a routerLink="/" class="brand">
          <span class="brand-star" aria-hidden="true">★</span>
          <span>Amigo Secreto <span class="brand-accent">de Natal</span></span>
        </a>
        @if (showHelp()) {
          <button
            #helpButton
            type="button"
            class="help-btn"
            aria-haspopup="dialog"
            [attr.aria-expanded]="helpOpen()"
            (click)="helpOpen.set(true)"
          >
            <!-- SVG direto (e não o <app-icon>) para não trazer todos os ícones ao carregamento inicial -->
            <svg class="help-btn-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01" />
            </svg>
            <span>Como usar</span>
          </button>
        }
      </div>
    </header>
    <main id="conteudo" class="site-main">
      <router-outlet />
    </main>
    <footer class="site-footer">Venha celebrar o Natal com a gente. Afinal, a uva passa junta, a gente também deveria juntar. 🎄</footer>
    <app-toasts />

    <!-- Tutorial por cima da tela atual: sem trocar de rota, carregado só ao abrir. -->
    @if (helpOpen()) {
      @defer (on immediate) {
        <app-tutorial [here]="tutorial.here()" (closed)="closeHelp()" />
      } @loading {
        <p class="tutorial-loading" role="status">Abrindo a ajuda…</p>
      }
    }
  `,
})
export class App {
  private readonly router = inject(Router);
  protected readonly tutorial = inject(TutorialContext);
  protected readonly helpOpen = signal(false);
  private readonly helpButton = viewChild<ElementRef<HTMLButtonElement>>('helpButton');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: typeof location === 'undefined' ? '/' : location.pathname },
  );

  /** "Como usar" é para os participantes: fica fora do painel do organizador (e do simulador). */
  protected readonly showHelp = computed(() => !/^\/admin(\/|$|\?)/.test(this.url()));

  protected closeHelp(): void {
    this.helpOpen.set(false);
    // Devolve o foco ao botão: a pessoa continua exatamente de onde parou.
    setTimeout(() => this.helpButton()?.nativeElement.focus());
  }
}
