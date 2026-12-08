// Configuração web do Firebase (pública por natureza; a segurança fica nas firestore.rules).
export const firebaseConfig = {
  apiKey: 'AIzaSyAftHTztesZEAok2uUNtFntumCSssOBj_A',
  authDomain: 'amigo-secreto-01.firebaseapp.com',
  projectId: 'amigo-secreto-01',
  storageBucket: 'amigo-secreto-01.firebasestorage.app',
  messagingSenderId: '935762329835',
  appId: '1:935762329835:web:d5cb4064ab7970f148beae',
};

/**
 * "Fazer login com o Google" (Google Identity Services + One Tap).
 * Cole aqui o "ID do cliente da Web" do Console do Firebase:
 * Authentication → Método de login → Google → Configuração do SDK da Web.
 * Formato: 935762329835-xxxxxxxx.apps.googleusercontent.com
 * Vazio = usa o popup do Firebase (funciona igual, sem One Tap).
 */
export const googleWebClientId = '935762329835-ckoo7vjk0om8nlel40gpjn2uoel8lm3l.apps.googleusercontent.com';
