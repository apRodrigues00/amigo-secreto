import { InjectionToken } from '@angular/core';
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { environment } from '../../../environments/environment';

/**
 * Instância do Firebase usada pelo fluxo do PARTICIPANTE.
 * Ela nunca importa nem usa o Firebase Auth: todas as requisições chegam ao
 * Firestore sem login (request.auth == null). É essa a condição exigida pelas
 * regras para ler `draws/{token}` — por isso o admin logado no painel não
 * consegue ler resultados, mas consegue ver o próprio resultado pelo link dele.
 */
export const PARTICIPANT_DB = new InjectionToken<Firestore>('PARTICIPANT_DB', {
  providedIn: 'root',
  factory: () => {
    const app = initializeApp(environment.firebase, 'participante');
    const db = getFirestore(app);
    if (environment.useEmulators) {
      connectFirestoreEmulator(db, location.hostname, 8080);
    }
    return db;
  },
});
