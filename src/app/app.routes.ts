import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./features/participant/home-code').then((m) => m.HomeCode),
    title: 'Amigo Secreto de Natal',
  },
  {
    path: 'convite/:token',
    loadComponent: () => import('./features/participant/invite-page').then((m) => m.InvitePage),
    title: 'Seu Amigo Secreto · Natal',
  },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes'),
  },
  {
    path: '**',
    loadComponent: () => import('./features/not-found').then((m) => m.NotFound),
    title: 'Página não encontrada',
  },
];
