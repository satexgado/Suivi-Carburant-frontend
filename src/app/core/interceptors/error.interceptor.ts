import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { mapHttpError, SKIP_ERROR_HANDLING, withParsedBlobBody } from '../services/http/api-error.util';

/**
 * Normalizes every HTTP error to `ApiError`, clears the auth session and
 * redirects to /login on 401, and shows a toast unless the request opted out
 * via the `SKIP_ERROR_HANDLING` header (set that when a component wants to
 * render its own inline error instead of a global toast).
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const notifications = inject(NotificationService);
  const authService = inject(AuthService);

  return next(req).pipe(
    // A failed download carries its explanation as a Blob: read it first so the message below is the server's own.
    catchError((raw: HttpErrorResponse) =>
      withParsedBlobBody(raw).pipe(
        switchMap((error) => {
          const apiError = mapHttpError(error);

          if (!req.headers.has(SKIP_ERROR_HANDLING)) {
            if (error.status === 401) {
              const current = router.url;
              authService.clearSession();
              if (!current.startsWith('/login')) {
                // Keep the page the user was on and say why they are back on the login form (audit B-14) —
                // the message is shown by LoginComponent, so no extra toast here.
                router.navigate(['/login'], { queryParams: { returnUrl: current, reason: 'expired' } });
                return throwError(() => apiError);
              }
            }
            notifications.error(apiError.message);
          }

          return throwError(() => apiError);
        }),
      ),
    ),
  );
};
