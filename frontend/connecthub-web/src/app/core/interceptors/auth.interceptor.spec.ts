import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;
  let navigate: jasmine.Spy;

  const sesion = (token: string) => ({ token, userId: 1, username: 'ana', email: 'ana@example.com' });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.currentUser.set(sesion('vencido'));
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });

  function responder401(url: string, antes = () => {}) {
    const error = jasmine.createSpy('error');
    http.get(url).subscribe({ error });
    antes();
    backend.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(error).toHaveBeenCalled();
  }

  it('ante un 401 cierra la sesión y va al login con la vista a la que volver', () => {
    spyOnProperty(TestBed.inject(Router), 'url').and.returnValue('/search?q=mapas');
    responder401('/api/notifications');
    expect(auth.isLoggedIn).toBeFalse();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { volver: '/search?q=mapas' } });
  });

  it('un 401 de /auth no cierra la sesión', () => {
    responder401('/api/auth/login');
    expect(auth.isLoggedIn).toBeTrue();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('un 401 de una sesión anterior no cierra la nueva', () => {
    responder401('/api/notifications', () => auth.currentUser.set(sesion('nuevo')));
    expect(auth.token).toBe('nuevo');
    expect(navigate).not.toHaveBeenCalled();
  });
});
