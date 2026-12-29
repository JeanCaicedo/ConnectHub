import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

// Límite de publicaciones y comentarios. El de la demo es el de DemoFilter en el backend.
export const MAX_TEXT = environment.demo ? 280 : 1000;

// Motivo por el que la demo rechazó algo, si lo hay.
export const demoReason = (err: HttpErrorResponse): string | undefined =>
  environment.demo ? err.error?.message : undefined;

// Solo en la demo: el servidor gratuito se duerme sin visitas y tarda cerca de un minuto en volver.
@Injectable({ providedIn: 'root' })
export class DemoService {
  // Qué contar mientras el API no responde. 'late': lleva más de lo normal.
  status = signal<'ok' | 'waking' | 'late'>('ok');

  private awake = false;
  private pending?: Promise<void>;

  // Se resuelve cuando el API responde; mientras tanto insiste y avisa.
  whenAwake(): Promise<void> {
    if (this.awake) return Promise.resolve();
    return this.pending ??= this.wake().finally(() => this.pending = undefined);
  }

  // Para cuando pudo dormirse desde la última vez.
  checkAgain(): Promise<void> {
    this.awake = false;
    return this.whenAwake();
  }

  private async wake(): Promise<void> {
    // Si contesta enseguida, no hace falta decir nada.
    const slow = setTimeout(() => this.status.set('waking'), 1500);
    const late = setTimeout(() => this.status.set('late'), 180_000);
    while (!await this.ping()) await new Promise(resolve => setTimeout(resolve, 3000));
    clearTimeout(slow);
    clearTimeout(late);
    this.awake = true;
    this.status.set('ok');
  }

  private ping(): Promise<boolean> {
    return fetch(`${environment.apiHost}/health`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) })
      .then(res => res.ok, () => false);
  }
}
