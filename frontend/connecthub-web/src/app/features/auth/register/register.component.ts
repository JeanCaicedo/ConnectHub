import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AuthFrameComponent } from '../auth-frame.component';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AuthFrameComponent],
  template: `
    <app-auth-frame>
      <form class="auth-form" [formGroup]="form" (ngSubmit)="onSubmit()">
        <h1>Crea tu cuenta</h1>
        <p class="muted">Solo necesitas un nombre, un correo y una contraseña.</p>

        <div>
          <label for="username">Nombre de usuario</label>
          <input id="username" type="text" formControlName="username" autocomplete="username"
                 [attr.aria-invalid]="invalid('username')" aria-describedby="username-error" />
          <p class="field-error" aria-live="polite" id="username-error">@if (invalid('username')) { Usa entre 3 y 50 caracteres. }</p>
        </div>

        <div>
          <label for="email">Correo</label>
          <input id="email" type="email" formControlName="email" autocomplete="email"
                 [attr.aria-invalid]="invalid('email')" aria-describedby="email-error" />
          <p class="field-error" aria-live="polite" id="email-error">@if (invalid('email')) { Escribe un correo válido, como nombre&#64;ejemplo.com. }</p>
        </div>

        <div>
          <label for="password">Contraseña</label>
          <input id="password" type="password" formControlName="password" autocomplete="new-password"
                 [attr.aria-invalid]="invalid('password')" aria-describedby="password-error" />
          <p class="field-error" aria-live="polite" id="password-error">@if (invalid('password')) { Usa al menos 6 caracteres. }</p>
        </div>

        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }

        <button type="submit" class="btn" [disabled]="loading()">
          {{ loading() ? 'Creando…' : 'Crear cuenta' }}
        </button>

        <p>¿Ya tienes cuenta? <a routerLink="/login">Inicia sesión</a></p>
      </form>
    </app-auth-frame>
  `
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);

  loading = signal(false);
  error = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  onSubmit() {
    if (this.form.invalid) {
      // Muestra qué falta en cada campo.
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => this.router.navigate(['/feed']),
      error: (err) => {
        this.error.set(err?.error?.message ?? 'No pudimos crear tu cuenta. Inténtalo de nuevo.');
        this.loading.set(false);
      }
    });
  }
}
