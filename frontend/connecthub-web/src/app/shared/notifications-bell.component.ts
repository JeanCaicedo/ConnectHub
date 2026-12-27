import { Component, ElementRef, OnDestroy, OnInit, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { NotificationService } from '../core/services/notification.service';
import { Notification } from '../core/models/models';
import { AvatarComponent } from './avatar.component';
import { IconComponent, IconName } from './icon.component';
import { FullDatePipe, TimeAgoPipe } from './time-ago.pipe';

@Component({
  selector: 'app-notifications-bell',
  standalone: true,
  imports: [AvatarComponent, IconComponent, FullDatePipe, TimeAgoPipe],
  template: `
    <button #trigger class="nav-item" type="button" (click)="toggle()"
            [attr.aria-expanded]="open()" aria-controls="notificaciones">
      <app-icon name="bell" />
      <span>Notificaciones</span>
      @if (notif.unreadCount() > 0) {
        <span class="badge">{{ notif.unreadCount() }}<span class="sr-only"> sin leer</span></span>
      }
    </button>

    @if (open()) {
      <section class="panel" id="notificaciones" aria-labelledby="notificaciones-titulo">
        <div class="panel-head">
          <h2 id="notificaciones-titulo">Notificaciones</h2>
          <button class="btn-ghost" type="button" (click)="close()" aria-label="Cerrar notificaciones">
            <app-icon name="close" />
          </button>
        </div>
        @if (notif.unreadCount() > 0) {
          <button class="btn-ghost read-all" type="button" (click)="notif.markAllRead()">
            <app-icon name="check" />Marcar todas como leídas
          </button>
        }
        <ul>
          @for (n of notif.notifications(); track n.id) {
            <li>
              <button class="item" type="button" [class.unread]="!n.isRead" (click)="onClick(n)">
                <span class="face">
                  <app-avatar [name]="n.fromUsername" [url]="n.fromUserAvatarUrl" />
                  <span class="kind" [class]="n.type"><app-icon [name]="icons[n.type]" [filled]="n.type !== 'Follow'" /></span>
                </span>
                <span class="text">
                  <span><strong>{{ '@' + n.fromUsername }}</strong> {{ action(n) }}</span>
                  <time [attr.datetime]="n.createdAt" [title]="n.createdAt | fullDate">{{ n.createdAt | timeAgo }}</time>
                </span>
                @if (!n.isRead) { <span class="dot"><span class="sr-only">Sin leer</span></span> }
              </button>
            </li>
          } @empty {
            <li class="empty">
              <p>Aquí verás quién te sigue, comenta o le da me gusta a lo que publicas.</p>
            </li>
          }
        </ul>
      </section>
    }

    <!-- La región existe siempre: así el lector de pantalla anuncia lo que entra en ella. -->
    <div role="status">
      @if (toast(); as t) {
        <div class="toast" [class.sr-only]="open()">
          <app-avatar [name]="t.fromUsername" [url]="t.fromUserAvatarUrl" />
          <span><strong>{{ '@' + t.fromUsername }}</strong> {{ action(t) }}</span>
        </div>
      }
    </div>
  `,
  styleUrl: './notifications-bell.component.scss',
  host: { '(document:click)': 'onDocumentClick($event)', '(keydown.escape)': 'open() && close()' }
})
export class NotificationsBellComponent implements OnInit, OnDestroy {
  notif = inject(NotificationService);
  private router = inject(Router);
  private host: HTMLElement = inject(ElementRef).nativeElement;

  // En pantallas anchas el panel cabe al lado del contenido y arranca abierto;
  // en las demás se abre encima, a petición.
  private wide = window.matchMedia('(min-width: 75rem)');
  private onWideChange = () => this.open.set(this.wide.matches);

  open = signal(this.wide.matches);
  toast = signal<Notification | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;
  private trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  icons: Record<Notification['type'], IconName> = { Like: 'heart', Comment: 'comment', Follow: 'user' };

  constructor() {
    // effect(): reacciona cuando llega una notificación en vivo y muestra el toast.
    effect(() => {
      const latest = this.notif.latest();
      if (latest) {
        this.toast.set(latest);
        // Ya mostrada: si no, el toast volvería a salir al regresar a esta vista.
        this.notif.latest.set(null);
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
      }
      // En Angular 18, un effect que escribe en señales tiene que pedirlo (si no, NG0600).
    }, { allowSignalWrites: true });
  }

  ngOnInit() {
    this.notif.load();
    this.notif.startConnection();
    this.wide.addEventListener('change', this.onWideChange);
  }

  ngOnDestroy() {
    // No cerramos la conexión aquí: es del servicio, que la cierra al salir de la sesión.
    this.wide.removeEventListener('change', this.onWideChange);
  }

  toggle() {
    this.open.update(v => !v);
  }

  close() {
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  // Abierto encima del contenido, se cierra al pulsar fuera (también al cambiar de vista).
  onDocumentClick(event: Event) {
    if (!this.wide.matches && !event.composedPath().includes(this.host)) this.open.set(false);
  }

  action(n: Notification): string {
    switch (n.type) {
      case 'Like': return 'le dio me gusta a tu publicación';
      case 'Comment': return 'comentó tu publicación';
      case 'Follow': return 'empezó a seguirte';
      default: return 'interactuó contigo';
    }
  }

  onClick(n: Notification) {
    if (!n.isRead) this.notif.markRead(n.id);
    if (!this.wide.matches) this.open.set(false);
    // Sin página de detalle de post: Follow lleva al perfil, el resto al feed.
    if (n.type === 'Follow') {
      this.router.navigate(['/profile', n.fromUserId]);
    } else {
      this.router.navigate(['/feed']);
    }
  }
}
