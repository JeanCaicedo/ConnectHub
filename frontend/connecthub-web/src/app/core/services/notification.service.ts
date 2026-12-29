import { Injectable, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import { Observable, filter } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { DemoService } from './demo.service';
import { Notification } from '../models/models';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private demo = inject(DemoService);
  private apiUrl = `${environment.apiHost}/api/notifications`;
  private hubUrl = `${environment.apiHost}/hubs/notifications`;

  notifications = signal<Notification[]>([]);
  unreadCount = signal(0);
  // Última recibida en vivo, para mostrar un toast efímero.
  latest = signal<Notification | null>(null);

  private connection?: HubConnection;
  // De quién son la conexión y los avisos de arriba (null: sin sesión).
  private userId = this.auth.currentUser()?.userId ?? null;

  constructor() {
    effect(() => this.syncUser(), { allowSignalWrites: true });
    if (environment.demo) this.disconnectWhenHidden();
  }

  // Los latidos de SignalR cuentan como visitas: una pestaña olvidada mantendría despierto el
  // servidor gratuito y gastaría sus horas del mes. Al volver a ella, se reconecta y se pone al día.
  private disconnectWhenHidden() {
    let timer: ReturnType<typeof setTimeout>;
    document.addEventListener('visibilitychange', () => {
      clearTimeout(timer);
      if (document.hidden) {
        timer = setTimeout(() => this.stopConnection(), 5 * 60_000);
      } else if (this.auth.isLoggedIn && (this.connection?.state ?? HubConnectionState.Disconnected) === HubConnectionState.Disconnected) {
        this.stopConnection();
        this.demo.checkAgain();
        this.load();
        this.startConnection();
      }
    });
  }

  // Si cambió el usuario (cerró sesión o entró otro encima), cerramos el WebSocket
  // y vaciamos la lista: el servicio es singleton, y si no el siguiente usuario
  // recibiría los avisos del anterior.
  private syncUser() {
    const userId = this.auth.currentUser()?.userId ?? null;
    if (userId === this.userId) return;

    this.userId = userId;
    this.stopConnection();
    this.notifications.set([]);
    this.unreadCount.set(0);
    this.latest.set(null);
  }

  // Descarta la respuesta si, mientras llegaba, cambió la sesión que la pidió.
  private forThisSession<T>(request: Observable<T>): Observable<T> {
    const token = this.auth.token;
    return request.pipe(filter(() => this.auth.token === token));
  }

  // Carga inicial desde la BD (las que ya existían).
  load() {
    // La campana puede crearse antes de que se ejecute el effect del constructor.
    this.syncUser();
    this.forThisSession(this.http.get<Notification[]>(this.apiUrl)).subscribe(data => {
      this.notifications.set(data);
      this.unreadCount.set(data.filter(n => !n.isRead).length);
    });
  }

  // Abre el WebSocket. Idempotente: si este usuario ya tiene conexión, no crea otra.
  startConnection() {
    this.syncUser();
    if (this.connection) return;

    const connection = this.connection = new HubConnectionBuilder()
      .withUrl(this.hubUrl, { accessTokenFactory: () => this.auth.token ?? '' })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    // El nombre "ReceiveNotification" debe coincidir con el del servidor.
    connection.on('ReceiveNotification', (n: Notification) => {
      // Cerrarse le toma un momento: lo que llegue mientras tanto ya no es nuestro.
      if (this.connection !== connection) return;
      this.notifications.update(list => [n, ...list]);
      this.unreadCount.update(c => c + 1);
      this.latest.set(n);
    });

    // En la demo hay que esperar a que el API despierte; entretanto pudo cerrarse la sesión.
    const started = environment.demo
      ? this.demo.whenAwake().then(() => this.connection === connection ? connection.start() : undefined)
      : connection.start();
    started.catch(err => console.error('SignalR error:', err));
  }

  stopConnection() {
    this.connection?.stop();
    this.connection = undefined;
  }

  markRead(id: number) {
    this.forThisSession(this.http.post(`${this.apiUrl}/${id}/read`, {})).subscribe(() => {
      this.notifications.update(list =>
        list.map(n => (n.id === id ? { ...n, isRead: true } : n)));
      this.unreadCount.update(c => Math.max(0, c - 1));
    });
  }

  markAllRead() {
    this.forThisSession(this.http.post(`${this.apiUrl}/read-all`, {})).subscribe(() => {
      this.notifications.update(list => list.map(n => ({ ...n, isRead: true })));
      this.unreadCount.set(0);
    });
  }
}
