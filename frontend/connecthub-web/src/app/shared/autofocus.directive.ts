import { Directive, ElementRef, afterNextRender, booleanAttribute, inject, input } from '@angular/core';

// Lleva el foco a lo que aparece en lugar del botón recién pulsado: al quitar ese
// botón de la página, quien usa el teclado se quedaría sin foco.
@Directive({ selector: '[appAutofocus]', standalone: true })
export class AutofocusDirective {
  appAutofocus = input(true, { transform: booleanAttribute });

  constructor() {
    const element: HTMLElement = inject(ElementRef).nativeElement;
    afterNextRender(() => { if (this.appAutofocus()) element.focus(); });
  }
}
