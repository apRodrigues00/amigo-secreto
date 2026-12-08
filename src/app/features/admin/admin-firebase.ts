import { InjectionToken, inject } from '@angular/core';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { environment } from '../../../environments/environment';

/**
 * Instância do Firebase EXCLUSIVA do painel (com Auth).
 * Fica no pacote lazy do /admin: o participante nunca baixa o Firebase Auth.
 * Todas as leituras desta instância vão autenticadas → as regras recusam
 * qualquer leitura de `draws` feita por ela.
 */
function adminApp(): FirebaseApp {
  return getApps().find((app) => app.name === 'admin') ?? initializeApp(environment.firebase, 'admin');
}

export const ADMIN_AUTH = new InjectionToken<Auth>('ADMIN_AUTH', {
  providedIn: 'root',
  factory: () => {
    const auth = getAuth(adminApp());
    auth.languageCode = 'pt-BR';
    if (environment.useEmulators) {
      connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    }
    return auth;
  },
});

export const ADMIN_DB = new InjectionToken<Firestore>('ADMIN_DB', {
  providedIn: 'root',
  factory: () => {
    inject(ADMIN_AUTH); // Auth registrado antes do Firestore → requisições já saem com o token do admin
    const db = getFirestore(adminApp());
    if (environment.useEmulators) {
      connectFirestoreEmulator(db, location.hostname, 8080);
    }
    return db;
  },
});
