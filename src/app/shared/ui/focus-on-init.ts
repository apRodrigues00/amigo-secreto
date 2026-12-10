import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';
import { ILLUSTRATION_MODE } from './illustration';

/** Move o foco para o título ao trocar de tela (ajuda leitores de tela, sem rolar a página). */
@Directive({
  selector: '[appFocusOnInit]',
  host: { tabindex: '-1' },
})
export class FocusOnInit {
  constructor() {
    // Nas prévias do tutorial a tela é só ilustração: o foco fica no tutorial.
    if (inject(ILLUSTRATION_MODE)) return;
    const el = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => el.nativeElement.focus({ preventScroll: true }));
  }
}
