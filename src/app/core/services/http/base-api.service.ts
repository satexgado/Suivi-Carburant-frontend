import { inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { PaginatedResponse, PaginationParams } from '../../models/common/pagination.model';
import { SKIP_ERROR_HANDLING } from './api-error.util';

export interface RequestOptions {
  /** Adds the SKIP_ERROR_HANDLING header — for a GET whose failure is already handled silently by the caller. */
  skipErrorHandling?: boolean;
  /** Sent as `If-Unmodified-Since` — optimistic-lock guard for concurrent-edit detection
   * (see Controller::guardOptimisticLock()). Omitted entirely when absent, so every other
   * caller of update() is unaffected. */
  ifUnmodifiedSince?: string;
}

/**
 * Base class for feature API services.
 * Subclasses set `resourcePath` and inherit URL building + the CRUD helpers.
 */
export abstract class BaseApiService {
  protected readonly http = inject(HttpClient);
  protected readonly apiUrl = environment.apiUrl;

  /** e.g. `clients`, `dossiers`, `document-types` */
  protected abstract readonly resourcePath: string;

  protected resourceUrl(): string {
    return `${this.apiUrl}/${this.resourcePath}`;
  }

  protected url(id?: number | string): string {
    const base = this.resourceUrl();
    return id !== undefined ? `${base}/${id}` : base;
  }

  protected toHttpParams(params?: PaginationParams | Record<string, unknown>): HttpParams {
    let httpParams = new HttpParams();
    if (!params) {
      return httpParams;
    }
    Object.entries(params).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return httpParams;
  }

  protected getList<T>(params?: PaginationParams): Observable<PaginatedResponse<T>> {
    return this.http.get<PaginatedResponse<T>>(this.resourceUrl(), { params: this.toHttpParams(params) });
  }

  protected getOne<T>(id: number | string, options?: RequestOptions): Observable<T> {
    const headers = options?.skipErrorHandling ? { [SKIP_ERROR_HANDLING]: '1' } : undefined;
    return this.http.get<T>(this.url(id), { headers });
  }

  protected create<T, B = Partial<T>>(body: B): Observable<T> {
    return this.http.post<T>(this.resourceUrl(), body);
  }

  protected update<T, B = Partial<T>>(id: number | string, body: B, options?: RequestOptions): Observable<T> {
    const headers = options?.ifUnmodifiedSince ? { 'If-Unmodified-Since': options.ifUnmodifiedSince } : undefined;
    return this.http.put<T>(this.url(id), body, { headers });
  }

  protected remove(id: number | string): Observable<void> {
    return this.http.delete<void>(this.url(id));
  }

  /** Lightweight polling target for concurrent-edit detection — see
   * Controller::updatedAtResponse(). skipErrorHandling: a failed ping shouldn't toast. */
  getUpdatedAt(id: number | string): Observable<{ updatedAt: string }> {
    return this.http.get<{ updatedAt: string }>(`${this.url(id)}/updated-at`, {
      headers: { [SKIP_ERROR_HANDLING]: '1' },
    });
  }
}
