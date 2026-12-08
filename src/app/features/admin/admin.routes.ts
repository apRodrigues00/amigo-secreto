import type { Routes } from '@angular/router';
import { adminGuard } from './admin-auth';

export default [
  {
    path: 'entrar',
    loadComponent: () => import('./login').then((m) => m.AdminLogin),
    title: 'Entrar · Painel do Amigo Secreto',
  },
  {
    path: '',
    canActivate: [adminGuard],
    children: [
      {
        path: '',
        loadComponent: () => import('./dashboard').then((m) => m.Dashboard),
        title: 'Painel do Amigo Secreto',
      },
      {
        path: 'participante/novo',
        loadComponent: () => import('./participant-form').then((m) => m.ParticipantForm),
        title: 'Novo participante',
      },
      {
        path: 'participante/:id',
        loadComponent: () => import('./participant-form').then((m) => m.ParticipantForm),
        title: 'Editar participante',
      },
      {
        path: 'festa',
        loadComponent: () => import('./event-settings').then((m) => m.EventSettings),
        title: 'Dados da festa',
      },
    ],
  },
] satisfies Routes;
