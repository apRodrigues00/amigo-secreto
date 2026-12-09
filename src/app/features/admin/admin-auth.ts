import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Router,
  type CanActivateChildFn,
  type CanActivateFn,
  type CanMatchFn,
  type UrlTree,
} from '@angular/router';
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { ADMIN_AUTH } from './admin-firebase';
import { disableGoogleAutoSelect } from './google-identity';

/** Mesmo e-mail das firestore.rules. */
export const ADMIN_EMAIL = 'dev.aprodrigues@gmail.com';

/**
 * Login com Google permite que QUALQUER conta Google se autentique no Firebase.
 * Por isso nunca basta "estar logado": a conta precisa ser exatamente a do admin
 * e ter o e-mail verificado (a mesma condição das firestore.rules).
 */
export function isAdminUser(user: Pick<User, 'email' | 'emailVerified'> | null | undefined): boolean {
  return !!user && user.emailVerified === true && user.email?.toLowerCase() === ADMIN_EMAIL;
}

@Injectable({ providedIn: 'root' })
export class AdminAuth {
  private readonly auth = inject(ADMIN_AUTH);

  /** undefined = ainda verificando a sessão · null = sem admin logado */
  readonly user = signal<User | null | undefined>(undefined);
  readonly isAdmin = computed(() => isAdminUser(this.user()));
  /** E-mail da última conta recusada (não é admin): mostrado na tela de login. */
  readonly rejectedEmail = signal<string | null>(null);
  /** Resolve quando o Firebase Auth terminou de restaurar a sessão (F5 não expulsa o admin). */
  readonly ready: Promise<void>;

  private rejectedUid: string | null = null;

  constructor() {
    onAuthStateChanged(this.auth, (user) => this.apply(user));
    this.ready = this.auth.authStateReady().then(() => this.apply(this.auth.currentUser));
    getRedirectResult(this.auth).catch(() => undefined);
  }

  /** Conta que não é a do admin: nunca é exposta como usuário e é deslogada na hora. */
  private apply(user: User | null): void {
    if (user && !isAdminUser(user)) {
      if (this.rejectedUid !== user.uid) {
        this.rejectedUid = user.uid;
        this.rejectedEmail.set(user.email ?? 'Esta conta');
        disableGoogleAutoSelect();
        void signOut(this.auth);
      }
      this.user.set(null);
      return;
    }
    if (user) {
      this.rejectedUid = null;
      this.rejectedEmail.set(null);
    }
    this.user.set(user);
  }

  clearRejection(): void {
    this.rejectedEmail.set(null);
  }

  /** Login com o ID token entregue pelo "Fazer login com o Google" (GIS). */
  async signInWithGoogleIdToken(idToken: string): Promise<void> {
    await signInWithCredential(this.auth, GoogleAuthProvider.credential(idToken));
  }

  /** Alternativa: popup do Firebase (emulador, ou se o script do Google não carregar). */
  async signIn(): Promise<void> {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(this.auth, provider);
    } catch (error) {
      const code = (error as { code?: string }).code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(this.auth, provider);
        return;
      }
      throw error;
    }
  }

  signOut(): Promise<void> {
    disableGoogleAutoSelect();
    return signOut(this.auth);
  }
}

/** Decisão única de todos os guards do /admin: espera o Auth e exige o admin exato. */
async function checkAdminAccess(): Promise<true | UrlTree> {
  const auth = inject(AdminAuth);
  const router = inject(Router);
  await auth.ready;
  return auth.isAdmin() ? true : router.createUrlTree(['/admin/entrar']);
}

/** Nem chega a casar a rota (nem baixa o código das telas) sem ser o admin. */
export const adminCanMatch: CanMatchFn = () => checkAdminAccess();
/** Protege a entrada na área do painel. */
export const adminCanActivate: CanActivateFn = () => checkAdminAccess();
/** Revalida a cada navegação entre telas do painel (ex.: sessão encerrada em outra aba). */
export const adminCanActivateChild: CanActivateChildFn = () => checkAdminAccess();
