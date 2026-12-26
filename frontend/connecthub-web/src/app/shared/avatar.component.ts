import { Component, computed, input } from '@angular/core';
import { environment } from '../../environments/environment';

const BACKGROUNDS = ['#ffcb2f', '#ff9db4', '#7ed3c9', '#9fcdf4', '#c3dc74', '#ffae73'];
const SKINS = ['#f7d2b4', '#e6ae83', '#c98a5b', '#99602f', '#6f4327'];
const HAIR_COLORS = ['#211c1d', '#4b2e20', '#7d4722', '#c88a3c', '#b5442c', '#d9d5cf'];
const SHIRTS = ['#1a1c1e', '#ffffff', '#00706d', '#d11a55', '#2c5aa3', '#e4592a'];

// Peinados: [detrás de la cara, delante de la cara].
const HAIRSTYLES = [
  ['', 'M13.500 22c-1.500-9 4-14 11-14s11.500 5 10 14c-.6-3-1.800-5.200-3.500-6.500-4 1.800-10 1.500-13 .2-2.200 1.200-3.900 3.300-4.500 6.300z'],
  ['M24 3a14.500 14.500 0 1 1 0 29 14.500 14.500 0 0 1 0-29z', 'M14 20c1-6 5-8.500 10-8.500S33 14 34 20c-3-3-6.500-4-10-4s-7 1-10 4z'],
  ['M11.500 41V20C11.500 11 17 6.500 24 6.500S36.500 11 36.500 20v21z', 'M13.500 22c0-8 4.500-12.500 10.500-12.500S34.500 14 34.500 22c-4.500-1.200-8.300-3.800-10.500-8-2.200 4.200-6 6.800-10.500 8z'],
  ['M24 1.500a5 5 0 1 1 0 10 5 5 0 0 1 0-10z', 'M13.500 21C13.500 12 18.500 8.500 24 8.500S34.500 12 34.500 21c-2-4.500-5.500-6.500-10.500-6.500s-8.500 2-10.500 6.500z'],
  ['M11 31V20C11 11 17 6.500 24 6.500S37 11 37 20v11c0 2-3 2.500-4.500 0h-17C14 33.500 11 33 11 31z', 'M13.500 21c0-8 4.500-12 10.500-12s10.500 4 10.500 12c-3-2.500-6.500-3.500-10.500-3.500S16.500 18.500 13.500 21z'],
  ['', 'M13 19C13 11 18 7.500 24 7.500S35 11 35 19h5.500c0 2-1.500 3-3.500 3-8-2-16-2-24-1z'],
  ['', 'M14 21l-1.500-10c3-4 8-5.500 12.500-5.500 5 0 8.500 2 10.500 5.500L34 21c-.8-3-1.800-5-3-6H17c-1.200 1-2.200 3-3 6z']
];

const EYES = [
  'M20 22.500v.6M28 22.500v.6',
  'M18.500 23.300q1.500-1.800 3 0M26.500 23.300q1.500-1.800 3 0',
  'M20 21.800v1.800M28 21.800v1.800',
  'M20 22.500v.6M26.500 23.300q1.500-1.800 3 0'
];
const MOUTHS = [
  'M20.500 27.500q3.500 3.200 7 0',
  'M20 27.200h8q-.7 4-4 4t-4-4z',
  'M21.500 28.500q3 1 5-.8',
  'M21 28h6'
];

// Rasgos sacados del nombre de usuario: el mismo nombre da siempre la misma cara.
export function avatarTraits(username: string) {
  let hash = 2166136261;
  for (const char of username) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  const pick = <T>(options: T[]): T => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822519);
    return options[(hash >>> 8) % options.length];
  };

  const [hairBack, hairFront] = pick(HAIRSTYLES);
  return {
    background: pick(BACKGROUNDS), skin: pick(SKINS), hair: pick(HAIR_COLORS), shirt: pick(SHIRTS),
    hairBack, hairFront, eyes: pick(EYES), mouth: pick(MOUTHS), glasses: pick([true, false, false])
  };
}

// Foto de la persona o, si no ha subido ninguna, una cara dibujada a partir de su nombre.
// Decorativo: el nombre siempre va escrito al lado.
@Component({
  selector: 'app-avatar',
  standalone: true,
  template: `
    @if (url(); as u) {
      <img [src]="u.startsWith('http') ? u : apiHost + u" alt="" />
    } @else {
      @let t = traits();
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect width="48" height="48" [attr.fill]="t.background" />
        <path [attr.d]="t.hairBack" [attr.fill]="t.hair" />
        <path d="M5 49c0-9 8.500-13 19-13s19 4 19 13z" [attr.fill]="t.shirt" />
        <g [attr.fill]="t.skin">
          <path d="M20 29h8v7.500a4 4 0 0 1-8 0z" />
          <circle cx="14" cy="23.500" r="2.200" /><circle cx="34" cy="23.500" r="2.200" />
          <path d="M14 20c0-6.500 4-10 10-10s10 3.500 10 10v3c0 6.500-4.500 10.500-10 10.500S14 29.500 14 23z" />
        </g>
        <path [attr.d]="t.hairFront" [attr.fill]="t.hair" />
        <g fill="none" stroke="#1a1c1e" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">
          <path [attr.d]="t.eyes" />
          <path [attr.d]="t.mouth" [attr.fill]="t.mouth.endsWith('z') ? '#fff' : 'none'" stroke-width="1.500" />
          @if (t.glasses) {
            <path d="M16.300 23a3.600 3.600 0 1 0 7.200 0 3.600 3.600 0 1 0-7.200 0zM24.500 23a3.600 3.600 0 1 0 7.200 0 3.600 3.600 0 1 0-7.200 0z" stroke-width="1.300" />
          }
        </g>
      </svg>
    }
  `,
  styles: [`
    :host { display: block; flex: none; width: var(--size, 2.75rem); height: var(--size, 2.75rem); border-radius: 50%; overflow: hidden; background: var(--surface-strong); }
    svg, img { display: block; width: 100%; height: 100%; object-fit: cover; }
  `]
})
export class AvatarComponent {
  name = input.required<string>();
  url = input<string | null>();
  apiHost = environment.apiHost;
  traits = computed(() => avatarTraits(this.name()));
}
