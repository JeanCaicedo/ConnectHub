import { Component } from '@angular/core';
import { AvatarComponent } from '../../shared/avatar.component';
import { LogoComponent } from '../../shared/logo.component';

// Marco de las pantallas de acceso: a un lado, una conversación de muestra; al otro, el formulario.
@Component({
  selector: 'app-auth-frame',
  standalone: true,
  imports: [AvatarComponent, LogoComponent],
  template: `
    <header>
      <app-logo />
      <div class="talk" aria-hidden="true">
        <div><app-avatar name="ines.datos" /><p>¿Alguien se apunta a revisar mi primer mapa?</p></div>
        <div class="reply"><app-avatar name="tomas.dev" /><p>Yo. Pásalo por aquí y lo vemos.</p></div>
        <div class="reply"><app-avatar name="luz.lab" /><p>¡Y yo! Me encantan los mapas.</p></div>
      </div>
      <p class="pitch">Publica, responde y entérate en el momento.</p>
    </header>
    <main><ng-content /></main>
  `,
  styles: [`
    :host { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); min-height: 100dvh; }
    header { display: flex; flex-direction: column; gap: 2rem; padding: 2rem 2.5rem 2.5rem; background: var(--rail); color: var(--rail-text); }
    .talk { display: grid; gap: 1.25rem; width: 100%; max-width: 30rem; margin: auto; --size: 4.5rem; }
    .talk app-avatar { box-shadow: 0 0 0 4px var(--bg); }
    .talk div { display: flex; align-items: center; gap: 1rem; }
    .talk p { padding: .875rem 1.25rem; border-radius: 8px 24px 24px; background: var(--bg); color: var(--text); font-size: 1.25rem; line-height: 1.35; }
    .talk .reply { flex-direction: row-reverse; }
    .talk .reply p { border-radius: 24px 8px 24px 24px; background: var(--rail-active); color: var(--rail-active-text); }
    .pitch { max-width: 18ch; font-size: 2.25rem; font-weight: 800; line-height: 1.1; letter-spacing: -.02em; text-wrap: balance; }
    main { display: grid; align-content: center; justify-items: center; padding: 2rem 1.25rem; }
    @media (max-width: 55.99rem) {
      :host { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; }
      header { padding: 1rem 1.25rem; }
      .talk, .pitch { display: none; }
      main { align-content: start; padding-top: 2.5rem; }
    }
  `]
})
export class AuthFrameComponent {}
