import type { Routes } from '@angular/router';
import { adminCanActivate, adminCanActivateChild, adminCanMatch } from './admin-auth';

export default [
  {
    path: 'entrar',
    loadComponent: () => import('./login').then((m) => m.AdminLogin),
    title: 'Entrar · Painel do Amigo Secreto',
  },
  {
    // TODA a área do painel (inclusive o simulador) fica sob os três guards.
    path: '',
    canMatch: [adminCanMatch],
    canActivate: [adminCanActivate],
    canActivateChild: [adminCanActivateChild],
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
        // Fica fora de features/admin: reutiliza as telas do participante, só em memória.
        path: 'simulador',
        loadComponent: () => import('../simulator/simulator-page').then((m) => m.SimulatorPage),
        title: 'Simulador do sorteio',
      },
      {
        path: 'festa',
        loadComponent: () => import('./event-settings').then((m) => m.EventSettings),
        title: 'Dados da festa',
      },
    ],
  },
] satisfies Routes;
