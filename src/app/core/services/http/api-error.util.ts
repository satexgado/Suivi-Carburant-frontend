import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, from, map, of } from 'rxjs';
import { ApiError, ApiValidationErrors } from '../../models/common/api-response.model';

/** Header to skip global error handling (toast + 401 redirect) — set when the caller handles its own errors, e.g. AuthService's session probe. */
export const SKIP_ERROR_HANDLING = 'X-Skip-Error-Handling';

export function mapHttpError(error: HttpErrorResponse): ApiError {
  if (error.error instanceof ErrorEvent) {
    return {
      status: 0,
      message: error.error.message || 'Erreur réseau',
    };
  }

  // Server unreachable (backend stopped, offline): the browser reports status 0 with no body —
  // "Erreur 0" told the user nothing (audit B-16).
  if (error.status === 0) {
    return { status: 0, message: 'Serveur injoignable — vérifiez votre connexion et réessayez.' };
  }

  // Laravel's raw "Unauthenticated." (English) must not reach the user (audit B-14).
  if (error.status === 401) {
    return { status: 401, message: 'Session expirée, veuillez vous reconnecter' };
  }

  const body = error.error as ApiValidationErrors | { message?: string };

  if (error.status === 422 && 'errors' in body && body.errors) {
    const messages = Object.values(body.errors).flat();
    return {
      status: 422,
      message: messages.join(' ') || body.message || 'Données invalides',
      validationErrors: body.errors,
    };
  }

  const messageByStatus: Record<number, string> = {
    401: 'Session expirée, veuillez vous reconnecter',
    403: 'Accès interdit',
    413: "L'envoi est trop volumineux pour le serveur. Réessayez avec des photos plus légères.",
    404: 'Ressource non trouvée',
  };

  return {
    status: error.status,
    message: body?.message || messageByStatus[error.status] || `Erreur ${error.status}`,
    details: body && typeof body === 'object' && !(body instanceof Blob) ? (body as Record<string, unknown>) : undefined,
  };
}

/** Blob.text() where it exists (every current browser), FileReader otherwise (jsdom in the unit tests). */
function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/**
 * A download (`responseType: 'blob'`) that fails still carries the server's JSON explanation, but as a Blob —
 * unreadable by mapHttpError(), which then fell back to a generic sentence. This reads the Blob and rebuilds the
 * error with the parsed body; any other error is returned untouched.
 */
export function withParsedBlobBody(error: HttpErrorResponse): Observable<HttpErrorResponse> {
  const blob = error.error;
  if (!(blob instanceof Blob) || !blob.type.includes('json')) {
    return of(error);
  }
  return from(readBlobText(blob)).pipe(
    map((text) => new HttpErrorResponse({ error: JSON.parse(text), headers: error.headers, status: error.status, statusText: error.statusText, url: error.url ?? undefined })),
    catchError(() => of(error)),
  );
}

export function getErrorMessage(error: unknown, fallback = 'Une erreur est survenue'): string {
  if (error instanceof HttpErrorResponse) {
    return mapHttpError(error).message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}
