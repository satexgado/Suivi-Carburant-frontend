import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import {
  FinanceDimension,
  FinanceGroup,
  FinanceLinesPage,
  FinanceQuery,
  FinanceSortField,
  FinanceSummary,
} from '../../../core/models/finances/finances.model';

/** GET /finances/* — the Finances page (permission `finances:read`). */
@Injectable({ providedIn: 'root' })
export class FinancesService extends BaseApiService {
  protected readonly resourcePath = 'finances';

  summary(query: FinanceQuery): Observable<FinanceSummary> {
    return this.http.get<FinanceSummary>(`${this.resourceUrl()}/summary`, { params: this.params(query, true) });
  }

  repartition(query: FinanceQuery, dimension: FinanceDimension): Observable<{ dimension: FinanceDimension; groups: FinanceGroup[] }> {
    return this.http.get<{ dimension: FinanceDimension; groups: FinanceGroup[] }>(`${this.resourceUrl()}/repartition`, {
      params: this.params(query, false).set('dimension', dimension),
    });
  }

  /** One page of the table (validated + pending demandes of the period), plus the totals of the whole selection. */
  lignes(query: FinanceQuery, page: number, perPage: number, sort: FinanceSortField, direction: 'asc' | 'desc'): Observable<FinanceLinesPage> {
    return this.http.get<FinanceLinesPage>(`${this.resourceUrl()}/lignes`, {
      params: this.params(query, false).set('page', page).set('per_page', perPage).set('sort', sort).set('direction', direction),
    });
  }

  /** The CSV of the lines the table shows, oldest first. */
  export(query: FinanceQuery): Observable<Blob> {
    return this.http.get(`${this.resourceUrl()}/export`, { params: this.params(query, false), responseType: 'blob' });
  }

  /**
   * The API's filter names. `withPrevious`: the previous period is only needed by the figures (variation), so the other
   * endpoints — and the cache key of the page — are not tied to it.
   */
  private params(query: FinanceQuery, withPrevious: boolean): HttpParams {
    return this.toHttpParams({
      search: query.search.trim(),
      region_id: query.regionId,
      site_id: query.siteId,
      projet_id: query.projetId,
      motif: query.motif,
      type_carburant: query.typeCarburant,
      statut: query.statut,
      date_from: query.dateFrom,
      date_to: query.dateTo,
      prev_from: withPrevious ? query.prevFrom : null,
      prev_to: withPrevious ? query.prevTo : null,
    });
  }
}
