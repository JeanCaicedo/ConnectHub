import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

// Interceptor funcional (Angular 18 moderno)
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token;

  if (token) {
    req = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
  }

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      // Token vencido o inválido: cerramos la sesión y volvemos al login,
      // que lo explica y al entrar regresa a esta misma vista.
      // En /auth un 401 son credenciales incorrectas y lo muestra el formulario.
      // Si el token ya cambió, la respuesta es de una sesión anterior: la ignoramos.
      if (err.status === 401 && token && auth.token === token && !req.url.includes('/api/auth/')) {
        auth.logout();
        router.navigate(['/login'], { queryParams: { volver: router.url } });
      }
      return throwError(() => err);
    })
  );
};
