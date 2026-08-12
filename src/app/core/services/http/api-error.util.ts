import { HttpErrorResponse } from '@angular/common/http';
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
    404: 'Ressource non trouvée',
  };

  return {
    status: error.status,
    message: body?.message || messageByStatus[error.status] || `Erreur ${error.status}`,
  };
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
