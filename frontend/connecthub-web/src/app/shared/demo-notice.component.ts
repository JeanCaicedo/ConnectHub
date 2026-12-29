import { Component, inject } from '@angular/core';
import { DemoService } from '../core/services/demo.service';

// Solo en la demo: qué es esto y, si el servidor está dormido, por qué toca esperar.
@Component({
  selector: 'app-demo-notice',
  standalone: true,
  template: `
    <p class="notice"><strong>Esto es una demo.</strong> Los datos son inventados y se borran cada pocas horas. No escribas datos ni contraseñas reales.</p>
    <div role="status">
      @switch (demo.status()) {
        @case ('waking') { <p class="wait">El servidor gratuito se está despertando. Puede tardar cerca de un minuto; la página sigue sola.</p> }
        @case ('late') { <p class="wait">El servidor está tardando más de lo normal. Seguimos intentando.</p> }
      }
    </div>
  `,
  styles: [`
    :host { display: block; font-size: .9375rem; }
    /* Mientras se espera al servidor, el aviso acompaña a quien ya bajó por la página. */
    :host(:has(.wait)) { position: sticky; top: 0; z-index: 20; padding-bottom: .5rem; background: var(--bg); }
    .wait { margin-top: .5rem; padding: .625rem .875rem; border: 1.5px solid var(--field); border-radius: 12px; }
  `]
})
export class DemoNoticeComponent {
  demo = inject(DemoService);

  constructor() {
    // Lo despierta desde la primera pantalla, sin esperar a que se pulse nada.
    this.demo.whenAwake();
  }
}
