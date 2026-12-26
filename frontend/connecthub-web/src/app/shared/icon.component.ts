import { Component, computed, input } from '@angular/core';

// Juego de iconos propio: trazo de 2 px, puntas redondas, rejilla de 24.
const ICONS = {
  home: 'M4 11.500 12 5l8 6.500V19a1.500 1.500 0 0 1-1.500 1.500h-4V15h-5v5.500h-4A1.500 1.500 0 0 1 4 19z',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 20 20',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4M12 5V3',
  chart: 'M5 20v-6M12 20V4M19 20V9.500',
  user: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.5-4 3.500-6 7.500-6s7 2 7.500 6',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',
  logout: 'M14 4H6.500A1.500 1.500 0 0 0 5 5.500v13A1.500 1.500 0 0 0 6.500 20H14M10 12h10.500M17 8.500l3.500 3.500-3.500 3.500',
  heart: 'M12 20C6 16 3.500 12.800 3.500 9.300A4.700 4.700 0 0 1 12 6.500a4.700 4.700 0 0 1 8.500 2.800C20.500 12.800 18 16 12 20z',
  comment: 'M7 4.500h10a3.500 3.500 0 0 1 3.500 3.500v5a3.500 3.500 0 0 1-3.500 3.500h-5L7.500 20v-3.500H7A3.500 3.500 0 0 1 3.500 13V8A3.500 3.500 0 0 1 7 4.500z',
  reply: 'M9.500 6 4.500 11l5 5M5 11h8.500a6 6 0 0 1 6 6v1.500',
  trash: 'M4.500 7h15M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10.500 11v5M13.500 11v5',
  image: 'M5.500 4.500h13A1.500 1.500 0 0 1 20 6v12a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18V6a1.500 1.500 0 0 1 1.500-1.500zM4.500 17l4.500-4.500 3 3 3-3 4.500 4.500M9 9.500h.01',
  camera: 'M8.500 6.500 10 4h4l1.500 2.500H19A1.500 1.500 0 0 1 20.500 8v10a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 18V8A1.500 1.500 0 0 1 5 6.500zM12 16a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600z',
  pencil: 'M4.500 19.500 5.500 15 16 4.500l3.500 3.500L9 18.500zM13.500 7l3.500 3.500',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  plus: 'M12 5v14M5 12h14'
};

export type IconName = keyof typeof ICONS;

// Siempre decorativo: el texto o el aria-label del botón dice qué hace.
@Component({
  selector: 'app-icon',
  standalone: true,
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" [attr.fill]="filled() ? 'currentColor' : 'none'">
      <path [attr.d]="path()" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  `,
  styles: [`
    :host { display: inline-flex; flex: none; width: 1.375rem; height: 1.375rem; }
    svg { width: 100%; height: 100%; }
  `]
})
export class IconComponent {
  name = input.required<IconName>();
  filled = input(false);
  path = computed(() => ICONS[this.name()]);
}
