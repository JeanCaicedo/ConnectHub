import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LoginComponent } from './login.component';

describe('LoginComponent al vencer la sesión', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', component: LoginComponent }]),
        provideHttpClient(), provideHttpClientTesting()
      ]
    });
  });
  afterEach(() => localStorage.clear());

  async function entrar(volver: string | null) {
    const harness = await RouterTestingHarness.create();
    const login = await harness.navigateByUrl(
      '/login' + (volver === null ? '' : '?volver=' + encodeURIComponent(volver)), LoginComponent);
    const aviso = harness.routeNativeElement!.textContent!.includes('Tu sesión venció');
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    login.form.setValue({ email: 'ana@example.com', password: 'clave-demo' });
    login.onSubmit();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/api/auth/login'))
      .flush({ token: 't', userId: 1, username: 'ana', email: 'ana@example.com' });
    return { aviso, destino: navigate.calls.mostRecent().args[0] };
  }

  it('lo dice y al entrar vuelve a la vista anterior', async () => {
    expect(await entrar('/search?q=%23mapas')).toEqual({ aviso: true, destino: '/search?q=%23mapas' });
  });

  for (const volver of [null, '', 'https://otro.example', '//otro.example', '/\\otro.example', 'javascript:alert(1)']) {
    it(`va al feed con volver=${volver}`, async () => {
      expect(await entrar(volver)).toEqual({ aviso: false, destino: '/feed' });
    });
  }
});
