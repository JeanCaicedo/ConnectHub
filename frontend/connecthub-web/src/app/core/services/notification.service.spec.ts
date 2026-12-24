import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { AuthResponse, Notification } from '../models/models';

const ana: AuthResponse = { token: 'token-ana', userId: 1, username: 'ana', email: 'ana@example.com' };
const luis: AuthResponse = { token: 'token-luis', userId: 2, username: 'luis', email: 'luis@example.com' };

const aviso: Notification = {
  id: 1, type: 'Follow', fromUserId: 3, fromUsername: 'marta', isRead: false, createdAt: '2026-01-01T00:00:00Z'
};

describe('NotificationService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
  });

  it('al cerrar sesión cierra la conexión y olvida los avisos', () => {
    const auth = TestBed.inject(AuthService);
    auth.currentUser.set(ana);

    const service = TestBed.inject(NotificationService);
    service.load();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/notifications')).flush([aviso]);
    service.latest.set(aviso);
    const stop = spyOn(service, 'stopConnection').and.callThrough();

    TestBed.flushEffects();
    expect(service.unreadCount()).toBe(1);
    expect(stop).not.toHaveBeenCalled();

    auth.logout();
    TestBed.flushEffects();
    expect(stop).toHaveBeenCalled();
    expect(service.notifications()).toEqual([]);
    expect(service.unreadCount()).toBe(0);
    expect(service.latest()).toBeNull();
  });

  describe('si entra otro usuario sin cerrar sesión', () => {
    let auth: AuthService;
    let service: NotificationService;
    let http: HttpTestingController;
    let conexiones: jasmine.SpyObj<HubConnection>[];

    beforeEach(() => {
      conexiones = [];
      spyOn(HubConnectionBuilder.prototype, 'build').and.callFake(() => {
        const conexion = jasmine.createSpyObj<HubConnection>('HubConnection', ['on', 'start', 'stop']);
        conexion.start.and.resolveTo();
        conexion.stop.and.resolveTo();
        conexiones.push(conexion);
        return conexion;
      });

      auth = TestBed.inject(AuthService);
      http = TestBed.inject(HttpTestingController);
      auth.currentUser.set(ana);
      service = TestBed.inject(NotificationService);
      service.load();
      http.expectOne(r => r.url.endsWith('/notifications')).flush([aviso]);
      service.startConnection();
      TestBed.flushEffects();
    });

    it('cierra la conexión anterior y vacía los avisos', () => {
      expect(service.unreadCount()).toBe(1);

      auth.currentUser.set(luis);
      TestBed.flushEffects();

      expect(conexiones[0].stop).toHaveBeenCalled();
      expect(service.notifications()).toEqual([]);
      expect(service.unreadCount()).toBe(0);

      service.startConnection();
      expect(conexiones.length).toBe(2);
    });

    it('abre una conexión nueva aunque la campana se cree antes que el effect', () => {
      auth.currentUser.set(luis);
      service.load();
      service.startConnection();
      http.expectOne(r => r.url.endsWith('/notifications')).flush([{ ...aviso, id: 2 }]);
      TestBed.flushEffects();

      expect(conexiones.length).toBe(2);
      expect(conexiones[0].stop).toHaveBeenCalled();
      expect(conexiones[1].stop).not.toHaveBeenCalled();
      // El effect no debe borrar lo que ya cargó el usuario nuevo.
      expect(service.notifications().map(n => n.id)).toEqual([2]);
    });

    it('ignora lo que llegue tarde por la conexión anterior', () => {
      const recibir = conexiones[0].on.calls.mostRecent().args[1];
      auth.currentUser.set(luis);
      TestBed.flushEffects();
      service.startConnection();

      recibir(aviso);
      expect(service.notifications()).toEqual([]);
      expect(service.latest()).toBeNull();
    });

    it('conserva la conexión si el usuario es el mismo', () => {
      auth.currentUser.set({ ...ana, token: 'otro-token' });
      TestBed.flushEffects();
      service.startConnection();

      expect(conexiones.length).toBe(1);
      expect(service.unreadCount()).toBe(1);
    });
  });

  it('ignora las respuestas que llegan después de cambiar la sesión', () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    auth.currentUser.set(ana);
    const service = TestBed.inject(NotificationService);
    service.load();
    service.markAllRead();

    auth.logout();
    TestBed.flushEffects();
    http.expectOne(r => r.url.endsWith('/notifications')).flush([aviso]);
    expect(service.notifications()).toEqual([]);
    expect(service.unreadCount()).toBe(0);

    auth.currentUser.set(luis);
    TestBed.flushEffects();
    service.load();
    http.expectOne(r => r.url.endsWith('/notifications')).flush([{ ...aviso, id: 2 }]);
    http.expectOne(r => r.url.endsWith('/read-all')).flush(null);
    expect(service.unreadCount()).toBe(1);
  });
});
