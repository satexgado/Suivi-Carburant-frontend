import { inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, finalize } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { LoadingService } from '../loading.service';
import { PaginatedResponse, PaginationParams } from '../../models/common/pagination.model';
import { SKIP_ERROR_HANDLING } from './api-error.util';

export interface RequestOptions {
  /** LoadingService key — defaults to `global`. Pass `null` to skip loading tracking. */
  loadingKey?: string | null;
  /** Adds the SKIP_ERROR_HANDLING header — for a GET whose failure is already handled silently by the caller. */
  skipErrorHandling?: boolean;
  /** Sent as `If-Unmodified-Since` — optimistic-lock guard for concurrent-edit detection
   * (see Controller::guardOptimisticLock()). Omitted entirely when absent, so every other
   * caller of update() is unaffected. */
  ifUnmodifiedSince?: string;
}

/**
 * Base class for feature API services.
 * Subclasses set `resourcePath` and inherit URL building + loading helpers.
 */
export abstract class BaseApiService {
  protected readonly http = inject(HttpClient);
  protected readonly loadingService = inject(LoadingService);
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

  protected trackLoading<T>(source: Observable<T>, loadingKey: string | null = 'global'): Observable<T> {
    if (loadingKey === null) {
      return source;
    }
    this.loadingService.start(loadingKey);
    return source.pipe(finalize(() => this.loadingService.stop(loadingKey)));
  }

  protected getList<T>(params?: PaginationParams, options?: RequestOptions): Observable<PaginatedResponse<T>> {
    return this.trackLoading(
      this.http.get<PaginatedResponse<T>>(this.resourceUrl(), { params: this.toHttpParams(params) }),
      options?.loadingKey ?? null
    );
  }

  protected getOne<T>(id: number | string, options?: RequestOptions): Observable<T> {
    const headers = options?.skipErrorHandling ? { [SKIP_ERROR_HANDLING]: '1' } : undefined;
    return this.trackLoading(this.http.get<T>(this.url(id), { headers }), options?.loadingKey ?? null);
  }

  protected create<T, B = Partial<T>>(body: B, options?: RequestOptions): Observable<T> {
    return this.trackLoading(this.http.post<T>(this.resourceUrl(), body), options?.loadingKey ?? null);
  }

  protected update<T, B = Partial<T>>(id: number | string, body: B, options?: RequestOptions): Observable<T> {
    const headers = options?.ifUnmodifiedSince ? { 'If-Unmodified-Since': options.ifUnmodifiedSince } : undefined;
    return this.trackLoading(this.http.put<T>(this.url(id), body, { headers }), options?.loadingKey ?? null);
  }

  protected remove(id: number | string, options?: RequestOptions): Observable<void> {
    return this.trackLoading(this.http.delete<void>(this.url(id)), options?.loadingKey ?? null);
  }

  /** Lightweight polling target for concurrent-edit detection — see
   * Controller::updatedAtResponse(). skipErrorHandling: a failed ping shouldn't toast. */
  getUpdatedAt(id: number | string): Observable<{ updatedAt: string }> {
    return this.http.get<{ updatedAt: string }>(`${this.url(id)}/updated-at`, {
      headers: { [SKIP_ERROR_HANDLING]: '1' },
    });
  }
}
