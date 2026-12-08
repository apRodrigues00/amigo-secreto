import { firebaseConfig, googleWebClientId } from './firebase-config';

// Produção: conecta no projeto Firebase real (plano Spark).
export const environment = {
  production: true,
  useEmulators: false,
  firebase: firebaseConfig,
  googleClientId: googleWebClientId,
};
