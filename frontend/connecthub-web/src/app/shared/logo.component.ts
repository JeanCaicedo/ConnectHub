import { Component } from '@angular/core';

// Dos globos de conversación que se enlazan.
@Component({
  selector: 'app-logo',
  standalone: true,
  template: `
    <svg viewBox="0 0 30 28" aria-hidden="true">
      <path fill="currentColor" d="M7 1h11a6 6 0 0 1 6 6v2.500h-7A6.500 6.500 0 0 0 10.500 16v1.200L6 20.500v-3.600A6 6 0 0 1 1 11V7a6 6 0 0 1 6-6z" />
      <path class="second" d="M17.500 12H24a5 5 0 0 1 5 5v2.500a5 5 0 0 1-2.500 4.300V28l-4.500-3.500h-4.500a5 5 0 0 1-5-5V17a5 5 0 0 1 5-5z" />
    </svg>
    <span>ConnectHub</span>
  `,
  styles: [`
    :host { display: inline-flex; align-items: center; gap: .625rem; font-size: 1.375rem; font-weight: 800; letter-spacing: -.015em; white-space: nowrap; }
    svg { flex: none; width: 2rem; height: auto; }
    .second { fill: #d11a55; }
    :host-context(body.dark) .second { fill: #ff7a9f; }
    :host-context(body.dark) svg { color: var(--brand); }
  `]
})
export class LogoComponent {}
