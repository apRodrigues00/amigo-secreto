import { firebaseConfig } from './firebase-config';

// Desenvolvimento: usa o Firebase Emulator Suite (npm run emulators), sem tocar nos dados reais.
// "demo-" faz o emulador funcionar 100% offline, sem precisar de acesso ao projeto.
export const environment = {
  production: false,
  useEmulators: true,
  firebase: { ...firebaseConfig, projectId: 'demo-amigo-secreto' },
  // O emulador de Auth não aceita tokens reais do Google: em dev usa o popup do emulador.
  googleClientId: '',
};
