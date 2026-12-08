/**
 * Google Identity Services (GIS): o "Fazer login com o Google" atual do Google,
 * com botão oficial, One Tap e FedCM (janela nativa do navegador).
 * Substitui o antigo Google Sign-In for Websites (gapi.auth2), já descontinuado.
 * O GIS entrega um ID token, e o Firebase Auth faz o login com ele (signInWithCredential).
 */

interface CredentialResponse {
  credential: string;
}

interface GsiButtonOptions {
  type?: 'standard' | 'icon';
  theme?: 'outline' | 'filled_blue' | 'filled_black';
  size?: 'large' | 'medium' | 'small';
  text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
  shape?: 'rectangular' | 'pill' | 'circle' | 'square';
  logo_alignment?: 'left' | 'center';
  width?: number;
  locale?: string;
}

interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (response: CredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
    ux_mode?: 'popup' | 'redirect';
    itp_support?: boolean;
    use_fedcm_for_prompt?: boolean;
    use_fedcm_for_button?: boolean;
  }): void;
  renderButton(parent: HTMLElement, options: GsiButtonOptions): void;
  prompt(): void;
  cancel(): void;
  disableAutoSelect(): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleAccountsId } };
  }
}

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let loader: Promise<GoogleAccountsId> | null = null;

/** Carrega o script do GIS uma única vez (só na tela de login do admin). */
export function loadGoogleIdentity(timeoutMs = 8000): Promise<GoogleAccountsId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  loader ??= new Promise<GoogleAccountsId>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    const timer = setTimeout(() => reject(new Error('GIS timeout')), timeoutMs);
    script.onload = () => {
      clearTimeout(timer);
      const id = window.google?.accounts?.id;
      if (id) resolve(id);
      else reject(new Error('GIS indisponível'));
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error('GIS não carregou'));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    loader = null; // permite tentar de novo depois
    throw error;
  });
  return loader;
}

let initializedFor: string | null = null;
let onCredential: ((idToken: string) => void) | null = null;

/** Prepara o GIS. O callback mais recente recebe o ID token do Google. */
export async function setupGoogleIdentity(clientId: string, callback: (idToken: string) => void): Promise<GoogleAccountsId> {
  const gis = await loadGoogleIdentity();
  onCredential = callback;
  if (initializedFor !== clientId) {
    gis.initialize({
      client_id: clientId,
      callback: (response) => onCredential?.(response.credential),
      auto_select: true, // One Tap entra direto quem já entrou antes
      cancel_on_tap_outside: true,
      context: 'signin',
      ux_mode: 'popup',
      itp_support: true, // One Tap também no Safari
      use_fedcm_for_prompt: true,
      use_fedcm_for_button: true,
    });
    initializedFor = clientId;
  }
  return gis;
}

/** Ao sair: impede o One Tap de entrar sozinho de novo na mesma hora. */
export function disableGoogleAutoSelect(): void {
  window.google?.accounts?.id?.disableAutoSelect();
}
