import { HttpInterceptorFn, HttpXsrfTokenExtractor } from '@angular/common/http';
import { inject } from '@angular/core';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Sends the Sanctum session cookie on every request, and manually attaches
 * X-XSRF-TOKEN on mutating requests. Angular's built-in XSRF interceptor
 * skips absolute URLs by design (it assumes a request to a different origin
 * shouldn't receive the token) — our API lives on a different port
 * (localhost:8000) than the app (localhost:4200), so that built-in
 * interceptor is always a no-op here. HttpXsrfTokenExtractor still reads the
 * XSRF-TOKEN cookie correctly; we just apply it ourselves.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  let cloned = req.clone({ withCredentials: true });

  if (MUTATING_METHODS.has(req.method)) {
    const token = inject(HttpXsrfTokenExtractor).getToken();
    if (token !== null) {
      cloned = cloned.clone({ setHeaders: { 'X-XSRF-TOKEN': token } });
    }
  }

  return next(cloned);
};
