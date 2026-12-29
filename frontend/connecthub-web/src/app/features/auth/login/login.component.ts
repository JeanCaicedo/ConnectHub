import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { environment } from '../../../../environments/environment';
import { DemoNoticeComponent } from '../../../shared/demo-notice.component';
import { AuthFrameComponent } from '../auth-frame.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthFrameComponent, DemoNoticeComponent],
  template: `
    <app-auth-frame>
      <form class="auth-form" [formGroup]="form" (ngSubmit)="onSubmit()">
        <h1>{{ demo ? 'Hola' : 'Hola de nuevo' }}</h1>
        @if (returnTo) {
          <p class="notice" role="alert">Tu sesión venció. Entra de nuevo para volver a donde estabas.</p>
        } @else if (demo) {
          <p class="muted">Entra con una cuenta de prueba, sin registrarte.</p>
        } @else {
          <p class="muted">Entra para seguir la conversación.</p>
        }

        @if (demo) {
          <app-demo-notice />
          <button type="button" class="btn" [disabled]="loading()" (click)="enterAs('nora.vega')">
            {{ loading() ? 'Entrando…' : 'Entrar como Nora' }}
          </button>
          <button type="button" class="btn outline" [disabled]="loading()" (click)="enterAs('tomas.dev')">Entrar como Tomás</button>
          <p class="muted">Para ver los avisos en vivo, abre las dos cuentas a la vez: una en esta ventana y otra en una de incógnito.</p>
        } @else {
          <div>
            <label for="email">Correo</label>
            <input id="email" type="email" formControlName="email" autocomplete="email"
                   [attr.aria-invalid]="invalid('email')" aria-describedby="email-error" />
            <p class="field-error" aria-live="polite" id="email-error">@if (invalid('email')) { Escribe un correo válido, como nombre&#64;ejemplo.com. }</p>
          </div>

          <div>
            <label for="password">Contraseña</label>
            <input id="password" type="password" formControlName="password" autocomplete="current-password"
                   [attr.aria-invalid]="invalid('password')" aria-describedby="password-error" />
            <p class="field-error" aria-live="polite" id="password-error">@if (invalid('password')) { La contraseña tiene al menos 6 caracteres. }</p>
          </div>
        }

        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }

        @if (!demo) {
          <button type="submit" class="btn" [disabled]="loading()">
            {{ loading() ? 'Entrando…' : 'Entrar' }}
          </button>

          <p>¿No tienes cuenta? <a routerLink="/register">Regístrate</a></p>
        }
      </form>
    </app-auth-frame>
  `
})
export class LoginComponent {
  demo = environment.demo;
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  // Lo pone el interceptor cuando vence la sesión. Viene en la dirección, así que solo
  // vale una ruta de la app: ni https://otro.sitio ni //otro.sitio.
  returnTo = inject(ActivatedRoute).snapshot.queryParamMap.get('volver')?.match(/^\/[^/\\].*/)?.[0];

  loading = signal(false);
  error = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  // Solo en la demo. La contraseña es pública: la misma de DemoSeed en el backend.
  enterAs(username: string) {
    this.form.setValue({ email: `${username}@example.com`, password: 'demo-connecthub' });
    this.onSubmit();
  }

  onSubmit() {
    if (this.form.invalid) {
      // Muestra qué falta en cada campo.
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => this.router.navigateByUrl(this.returnTo ?? '/feed'),
      error: (err) => {
        this.error.set(err?.error?.message ?? 'No pudimos iniciar tu sesión. Inténtalo de nuevo.');
        this.loading.set(false);
      }
    });
  }
}
