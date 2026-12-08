import { Injectable, computed, inject, signal } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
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

export function isAdminUser(user: User | null | undefined): boolean {
  return !!user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL;
}

@Injectable({ providedIn: 'root' })
export class AdminAuth {
  private readonly auth = inject(ADMIN_AUTH);

  /** undefined = ainda verificando a sessão */
  readonly user = signal<User | null | undefined>(undefined);
  readonly isAdmin = computed(() => isAdminUser(this.user()));
  readonly ready: Promise<void>;

  constructor() {
    this.ready = new Promise((resolve) => {
      onAuthStateChanged(this.auth, (user) => {
        this.user.set(user);
        resolve();
      });
    });
    getRedirectResult(this.auth).catch(() => undefined);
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

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AdminAuth);
  const router = inject(Router);
  await auth.ready;
  return auth.isAdmin() ? true : router.createUrlTree(['/admin/entrar']);
};
