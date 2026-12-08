import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { FocusOnInit } from '../../shared/ui/focus-on-init';
import { Icon } from '../../shared/ui/icon';
import { AdminAuth } from './admin-auth';
import { setupGoogleIdentity } from './google-identity';

type GoogleMode = 'loading' | 'gis' | 'popup';

@Component({
  selector: 'app-admin-login',
  imports: [Icon, RouterLink, FocusOnInit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="screen" animate.enter="screen-enter">
      <div class="card flex flex-col gap-5 text-center">
        <h1 class="screen-title" appFocusOnInit>Painel do organizador</h1>
        @if (auth.user() === undefined) {
          <p class="screen-lead" role="status">Verificando…</p>
        } @else if (auth.user() && !auth.isAdmin()) {
          <p class="notice notice-danger" role="alert">
            A conta <strong>{{ auth.user()?.email }}</strong> não tem permissão para organizar este Amigo Secreto.
          </p>
          <button type="button" class="btn btn-secondary btn-xl w-full" (click)="switchAccount()">
            <app-icon name="logout" />
            <span>Sair e entrar com outra conta</span>
          </button>
        } @else {
          <p class="screen-lead">Entre com a sua conta Google para cadastrar participantes e liberar o sorteio.</p>

          <!-- Botão oficial "Fazer login com o Google" (Google Identity Services) -->
          <div class="gis-slot" [class.hidden]="mode() !== 'gis'" [attr.aria-busy]="busy()">
            <div #gisButton></div>
          </div>

          @if (mode() === 'loading') {
            <p class="text-tinta-suave" role="status">Preparando o login…</p>
          } @else if (mode() === 'popup') {
            <button type="button" class="btn btn-primary btn-xl w-full" (click)="signInPopup()" [disabled]="busy()">
              <app-icon name="google" />
              <span>{{ busy() ? 'Abrindo…' : 'Fazer login com o Google' }}</span>
            </button>
          }
          @if (busy() && mode() === 'gis') {
            <p class="text-tinta-suave" role="status">Entrando…</p>
          }
          <p class="field-error" role="alert">{{ error() }}</p>
        }
        <a routerLink="/" class="btn btn-ghost w-full">
          <app-icon name="home" />
          <span>Voltar ao início</span>
        </a>
      </div>
    </section>
  `,
})
export class AdminLogin {
  protected readonly auth = inject(AdminAuth);
  private readonly router = inject(Router);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly mode = signal<GoogleMode>(environment.googleClientId ? 'loading' : 'popup');

  private readonly gisButton = viewChild<ElementRef<HTMLElement>>('gisButton');
  private destroyed = false;
  private rendered = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      window.google?.accounts?.id?.cancel();
    });

    effect(() => {
      if (this.auth.isAdmin()) void this.router.navigateByUrl('/admin');
    });

    // Renderiza o botão do Google quando a área de login estiver na tela (usuário deslogado).
    effect(() => {
      const host = this.gisButton()?.nativeElement;
      const loggedOut = this.auth.user() === null;
      if (host && loggedOut && !this.rendered && environment.googleClientId) {
        this.rendered = true;
        void this.renderGoogleButton(host);
      }
    });
  }

  private async renderGoogleButton(host: HTMLElement): Promise<void> {
    try {
      const gis = await setupGoogleIdentity(environment.googleClientId, (idToken) => void this.signInWithToken(idToken));
      if (this.destroyed) return;
      gis.renderButton(host, {
        type: 'standard',
        theme: 'filled_blue',
        size: 'large',
        text: 'signin_with',
        shape: 'pill',
        logo_alignment: 'left',
        width: Math.min(400, Math.max(240, (host.closest('.card')?.clientWidth ?? 368) - 48)),
        locale: 'pt-BR',
      });
      this.mode.set('gis');
      gis.prompt(); // One Tap: quem já entrou antes entra com um toque
    } catch {
      // Sem acesso ao script do Google (rede/bloqueador): usa o popup do Firebase.
      if (!this.destroyed) this.mode.set('popup');
    }
  }

  private async signInWithToken(idToken: string): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.signInWithGoogleIdToken(idToken);
    } catch {
      this.error.set('Não foi possível entrar agora. Tente de novo em instantes.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async signInPopup(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.signIn();
    } catch {
      this.error.set('Não foi possível entrar agora. Tente de novo em instantes.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async switchAccount(): Promise<void> {
    this.rendered = false;
    await this.auth.signOut();
  }
}
