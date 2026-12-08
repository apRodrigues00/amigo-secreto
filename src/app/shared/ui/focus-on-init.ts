import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/** Move o foco para o título ao trocar de tela (ajuda leitores de tela, sem rolar a página). */
@Directive({
  selector: '[appFocusOnInit]',
  host: { tabindex: '-1' },
})
export class FocusOnInit {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => el.nativeElement.focus({ preventScroll: true }));
  }
}
