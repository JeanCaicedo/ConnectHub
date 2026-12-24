import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { Notification } from '../models/models';

describe('NotificationService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
  });

  it('al cerrar sesión cierra la conexión y olvida los avisos', () => {
    const auth = TestBed.inject(AuthService);
    auth.currentUser.set({ token: 't', userId: 1, username: 'ana', email: 'ana@example.com' });

    const service = TestBed.inject(NotificationService);
    const aviso: Notification = {
      id: 1, type: 'Follow', fromUserId: 2, fromUsername: 'luis', isRead: false, createdAt: '2026-01-01'
    };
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
});
