import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Garland } from './shared/ui/garland';
import { Snow } from './shared/ui/snow';
import { Toasts } from './shared/ui/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, Snow, Garland, Toasts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-snow />
    <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
    <header class="site-header">
      <app-garland />
      <a routerLink="/" class="brand">
        <span class="brand-star" aria-hidden="true">★</span>
        <span>Amigo Secreto <span class="brand-accent">de Natal</span></span>
      </a>
    </header>
    <main id="conteudo" class="site-main">
      <router-outlet />
    </main>
    <footer class="site-footer">Venha celebrar o Natal com a gente. Afinal, a uva passa junta, a gente também deveria juntar. 🎄</footer>
    <app-toasts />
  `,
})
export class App {}
