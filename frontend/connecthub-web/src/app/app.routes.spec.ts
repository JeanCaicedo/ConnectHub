import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './core/services/auth.service';

describe('rutas de acceso', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()]
    });
  });

  for (const url of ['/login', '/register']) {
    it(`${url} lleva al feed si ya hay sesión`, async () => {
      TestBed.inject(AuthService).currentUser.set({
        token: 't', userId: 1, username: 'ana', email: 'ana@example.com'
      });
      const router = TestBed.inject(Router);
      await router.navigateByUrl(url);
      expect(router.url).toBe('/feed');
    });

    it(`${url} se abre si no hay sesión`, async () => {
      const router = TestBed.inject(Router);
      await router.navigateByUrl(url);
      expect(router.url).toBe(url);
    });
  }
});
