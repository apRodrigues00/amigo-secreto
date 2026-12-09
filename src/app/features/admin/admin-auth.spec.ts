import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  UrlTree,
  type ActivatedRouteSnapshot,
  type Route,
  type RouterStateSnapshot,
  type UrlSegment,
} from '@angular/router';
import adminRoutes from './admin.routes';
import {
  ADMIN_EMAIL,
  AdminAuth,
  adminCanActivate,
  adminCanActivateChild,
  adminCanMatch,
  isAdminUser,
} from './admin-auth';

interface FakeAuth {
  ready: Promise<void>;
  isAdmin: () => boolean;
}

function setup(fake: FakeAuth): void {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AdminAuth, useValue: fake }],
  });
}

const route = {} as ActivatedRouteSnapshot;
const state = {} as RouterStateSnapshot;

/** Roda os três guards e devolve o resultado de cada um. */
async function runGuards(): Promise<unknown[]> {
  return Promise.all([
    TestBed.runInInjectionContext(() => adminCanMatch({} as Route, [] as UrlSegment[], {} as Parameters<typeof adminCanMatch>[2])),
    TestBed.runInInjectionContext(() => adminCanActivate(route, state)),
    TestBed.runInInjectionContext(() => adminCanActivateChild(route, state)),
  ]);
}

function expectRedirectToLogin(result: unknown): void {
  expect(result).toBeInstanceOf(UrlTree);
  expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/admin/entrar');
}

describe('guards do /admin', () => {
  it('usuário deslogado → redireciona para /admin/entrar (nos 3 guards)', async () => {
    setup({ ready: Promise.resolve(), isAdmin: () => false });
    for (const result of await runGuards()) expectRedirectToLogin(result);
  });

  it('conta Google que NÃO é a do admin → redireciona (não basta estar logado)', async () => {
    // AdminAuth.isAdmin() é falso para qualquer outra conta Google, mesmo autenticada.
    setup({ ready: Promise.resolve(), isAdmin: () => isAdminUser({ email: 'curioso@gmail.com', emailVerified: true }) });
    for (const result of await runGuards()) expectRedirectToLogin(result);
  });

  it('admin autorizado → acesso liberado (nos 3 guards)', async () => {
    setup({ ready: Promise.resolve(), isAdmin: () => isAdminUser({ email: ADMIN_EMAIL, emailVerified: true }) });
    expect(await runGuards()).toEqual([true, true, true]);
  });

  it('espera o Firebase Auth restaurar a sessão antes de decidir (F5 não expulsa o admin)', async () => {
    let restore!: () => void;
    let restored = false;
    setup({
      ready: new Promise<void>((resolve) => (restore = resolve)),
      isAdmin: () => restored, // antes de restaurar, ainda não há usuário
    });
    let settled = false;
    const pending = TestBed.runInInjectionContext(() => adminCanActivate(route, state)) as Promise<unknown>;
    void pending.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false); // não decide (nem redireciona) antes do Auth ficar pronto
    restored = true;
    restore();
    expect(await pending).toBe(true);
  });
});

describe('isAdminUser (mesma condição das firestore.rules)', () => {
  it('aceita só o e-mail do admin, verificado', () => {
    expect(isAdminUser({ email: ADMIN_EMAIL, emailVerified: true })).toBe(true);
    expect(isAdminUser({ email: ADMIN_EMAIL.toUpperCase(), emailVerified: true })).toBe(true);
  });

  it('recusa deslogado, outra conta e e-mail não verificado', () => {
    expect(isAdminUser(null)).toBe(false);
    expect(isAdminUser(undefined)).toBe(false);
    expect(isAdminUser({ email: 'outra.pessoa@gmail.com', emailVerified: true })).toBe(false);
    expect(isAdminUser({ email: ADMIN_EMAIL, emailVerified: false })).toBe(false);
    expect(isAdminUser({ email: null, emailVerified: true })).toBe(false);
    expect(isAdminUser({ email: `x${ADMIN_EMAIL}`, emailVerified: true })).toBe(false);
  });
});

describe('configuração das rotas do /admin', () => {
  it('só "entrar" fica fora dos guards; painel, participantes, festa e simulador ficam dentro', () => {
    const [login, area] = adminRoutes;
    expect(login.path).toBe('entrar');
    expect(login.canMatch ?? login.canActivate).toBeUndefined();
    expect(area.canMatch).toEqual([adminCanMatch]);
    expect(area.canActivate).toEqual([adminCanActivate]);
    expect(area.canActivateChild).toEqual([adminCanActivateChild]);
    expect(area.children?.map((c) => c.path)).toEqual(
      expect.arrayContaining(['', 'participante/novo', 'participante/:id', 'simulador', 'festa']),
    );
    expect(adminRoutes.length).toBe(2);
  });
});
