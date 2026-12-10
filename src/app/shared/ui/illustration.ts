import { InjectionToken } from '@angular/core';

/**
 * true dentro das prévias ilustrativas do tutorial "Como usar": os componentes reais
 * aparecem só como figura (sem roubar o foco, sem efeitos colaterais).
 */
export const ILLUSTRATION_MODE = new InjectionToken<boolean>('ILLUSTRATION_MODE', {
  providedIn: 'root',
  factory: () => false,
});
