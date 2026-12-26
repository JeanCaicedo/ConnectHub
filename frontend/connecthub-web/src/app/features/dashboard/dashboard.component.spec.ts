import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  it('pide los días en la hora local y los rotula sin correrlos', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    // Colombia: UTC-5.
    spyOn(Date.prototype, 'getTimezoneOffset').and.returnValue(300);
    const dash = TestBed.runInInjectionContext(() => new DashboardComponent());
    dash.ngOnInit();

    const http = TestBed.inject(HttpTestingController);
    for (const ruta of ['posts-per-day', 'likes-received', 'followers-growth']) {
      const req = http.expectOne(r => r.url.endsWith(ruta));
      expect(req.request.params.get('utcOffset')).toBe('-300');
      req.flush([{ date: '2026-12-01', count: 1 }, { date: '2026-12-24', count: 2 }]);
    }
    http.expectOne(r => r.url.endsWith('top-posts')).flush([]);
    http.expectOne(r => r.url.endsWith('engagement-rate')).flush(
      { postsCount: 3, likesReceived: 3, commentsReceived: 0, followersCount: 2, engagementRate: 1 });

    expect(dash.postsChart().labels).toEqual(['1 dic', '24 dic']);
    expect(dash.postsSummary()).toBe('3 en 30 días. El mejor fue el 24 dic, con 2.');
    expect(dash.followersSummary()).toBe('1 más que hace 30 días.');
  });
});
