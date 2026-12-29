import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { DemoService } from '../services/demo.service';

// Solo en la demo: las peticiones esperan a que el API despierte, y si no contesta
// (0, o el error del proxy) se repiten una vez cuando vuelva.
export const demoInterceptor: HttpInterceptorFn = (req, next) => {
  const demo = inject(DemoService);

  return from(demo.whenAwake()).pipe(
    switchMap(() => next(req)),
    catchError((err: HttpErrorResponse) => [0, 502, 503, 504].includes(err.status)
      ? from(demo.checkAgain()).pipe(switchMap(() => next(req)))
      : throwError(() => err))
  );
};
