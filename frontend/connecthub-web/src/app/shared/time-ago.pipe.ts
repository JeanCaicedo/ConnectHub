import { Pipe, PipeTransform } from '@angular/core';

const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto', style: 'short' });
// La forma corta de los días es "hace 4 d", que en español no se usa.
const relativeDays = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const sameYear = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const otherYear = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });
const monthYear = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });
const full = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23' });

// "ahora", "hace 5 min", "hace 3 h", "ayer", "hace 4 días" y, desde una semana, "12 dic".
export function timeAgo(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 24 * 60) return relative.format(-Math.floor(minutes / 60), 'hour');

  // Días de calendario, para que "ayer" sea de verdad el día anterior.
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (days < 7) return relativeDays.format(-days, 'day');
  return (date.getFullYear() === now.getFullYear() ? sameYear : otherYear).format(date);
}

// Impuro para que "hace 5 min" avance con la vista abierta: se recalcula en cada detección de
// cambios, y los latidos de SignalR provocan una cada pocos segundos.
@Pipe({ name: 'timeAgo', standalone: true, pure: false })
export class TimeAgoPipe implements PipeTransform {
  transform = (iso: string) => timeAgo(iso);
}

// "24 de diciembre de 2026, 17:42", para el title de las fechas relativas.
@Pipe({ name: 'fullDate', standalone: true })
export class FullDatePipe implements PipeTransform {
  transform = (iso: string) => full.format(new Date(iso));
}

// "marzo de 2026"
@Pipe({ name: 'monthYear', standalone: true })
export class MonthYearPipe implements PipeTransform {
  transform = (iso: string) => monthYear.format(new Date(iso));
}
