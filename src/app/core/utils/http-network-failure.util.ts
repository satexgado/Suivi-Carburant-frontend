import { HttpErrorResponse } from '@angular/common/http';

/**
 * Bloc 3 PWA — true only when the browser couldn't complete the request at all
 * (offline, DNS failure, connection refused/timeout) — Angular's HttpClient reports
 * these as status 0, distinct from a real HTTP error status returned by a reachable
 * server (401/403/404/500…), which must keep failing normally rather than silently
 * falling back to a stale snapshot.
 *
 * Callers never actually see a raw HttpErrorResponse: the global errorInterceptor
 * (core/interceptors/error.interceptor.ts) always maps it to an ApiError first and
 * rethrows that instead, preserving `status` (including the 0 case — see
 * mapHttpError's ErrorEvent branch). So this checks for a `status` field rather than
 * `instanceof HttpErrorResponse`, which would never match past that interceptor.
 */
export function isNetworkFailure(err: unknown): boolean {
  if (err instanceof HttpErrorResponse) {
    return err.status === 0;
  }
  return typeof err === 'object' && err !== null && 'status' in err && (err as { status: unknown }).status === 0;
}
