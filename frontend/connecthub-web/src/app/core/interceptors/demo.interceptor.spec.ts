import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DemoService } from '../services/demo.service';
import { demoInterceptor } from './demo.interceptor';

describe('demoInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let demo: DemoService;
  let despierto: boolean;

  // Deja que terminen las promesas pendientes, sin adelantar el reloj.
  const respirar = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

  beforeEach(() => {
    jasmine.clock().install();
    despierto = true;
    spyOn(window, 'fetch').and.callFake(async () => {
      if (!despierto) throw new TypeError('Failed to fetch');
      return new Response('ok');
    });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([demoInterceptor])), provideHttpClientTesting()]
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    demo = TestBed.inject(DemoService);
  });
  afterEach(() => jasmine.clock().uninstall());

  it('con el API dormido avisa, insiste y manda la petición cuando responde', async () => {
    despierto = false;
    const next = jasmine.createSpy('next');
    http.get('/api/posts').subscribe({ next, error: fail });
    await respirar();
    expect(demo.status()).toBe('ok');

    jasmine.clock().tick(1500);
    expect(demo.status()).toBe('waking');
    backend.expectNone('/api/posts');

    despierto = true;
    jasmine.clock().tick(1500);
    await respirar();
    backend.expectOne('/api/posts').flush([]);
    expect(next).toHaveBeenCalledWith([]);
    expect(demo.status()).toBe('ok');
  });

  it('si el API se durmió a mitad, repite la petición una sola vez', async () => {
    const error = jasmine.createSpy('error');
    http.get('/api/posts').subscribe({ error });
    await respirar();
    backend.expectOne('/api/posts').flush('', { status: 503, statusText: 'Service Unavailable' });
    await respirar();
    backend.expectOne('/api/posts').flush('', { status: 503, statusText: 'Service Unavailable' });
    await respirar();
    backend.expectNone('/api/posts');
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('un rechazo del API no se repite', async () => {
    const error = jasmine.createSpy('error');
    http.post('/api/posts', {}).subscribe({ error });
    await respirar();
    backend.expectOne('/api/posts').flush({ message: 'no' }, { status: 429, statusText: 'Too Many Requests' });
    await respirar();
    backend.expectNone('/api/posts');
    expect(error).toHaveBeenCalledTimes(1);
  });
});
