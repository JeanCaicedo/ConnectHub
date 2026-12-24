import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NotificationService } from '../core/services/notification.service';
import { NotificationsBellComponent } from './notifications-bell.component';

describe('NotificationsBellComponent', () => {
  it('muestra un toast cuando llega una notificación en vivo', () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const notif = TestBed.inject(NotificationService);
    spyOn(notif, 'startConnection');

    const fixture = TestBed.createComponent(NotificationsBellComponent);
    fixture.detectChanges();
    notif.latest.set({
      id: 1, type: 'Follow', fromUserId: 2, fromUsername: 'luis', isRead: false, createdAt: '2026-01-01'
    });
    fixture.detectChanges();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.toast')?.textContent).toContain('@luis empezó a seguirte');
  });
});
