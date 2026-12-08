import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FocusOnInit } from '../shared/ui/focus-on-init';
import { Icon } from '../shared/ui/icon';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, Icon, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen text-center" animate.enter="screen-enter">
      <h1 class="screen-title" appFocusOnInit>Essa página não existe</h1>
      <p class="screen-lead">Parece que o endereço está diferente. Vamos voltar ao início?</p>
      <a routerLink="/" class="btn btn-primary btn-xl w-full">
        <app-icon name="home" />
        <span>Ir para o início</span>
      </a>
    </section>
  `,
})
export class NotFound {}
