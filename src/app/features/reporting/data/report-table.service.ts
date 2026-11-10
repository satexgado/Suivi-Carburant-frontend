import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ReportEntity, ReportScope, ReportTableResult } from '../../../core/models/reporting/reporting.model';

export interface ReportTableQuery {
  entity: ReportEntity;
  columns: string[];
  /** The list screens' own filters (ReportTableController delegates to Vehicle/DemandeCarburantController::applyFilters()). */
  filters?: Record<string, unknown>;
  /** A report's scope (metric + filters): replaces `filters`, the rows are then those the report's chart adds up. */
  scope?: ReportScope | null;
  page?: number;
  perPage?: number;
}

/** Bloc-2 tabular report — column selection, listing either a report's own rows (scope) or the entity's list-screen filters. */
@Injectable({ providedIn: 'root' })
export class ReportTableService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/reporting/table`;

  fetch(query: ReportTableQuery): Observable<ReportTableResult> {
    let params = new HttpParams().set('entity', query.entity).set('page', query.page ?? 1).set('per_page', query.perPage ?? 15);
    query.columns.forEach((col) => (params = params.append('columns[]', col)));

    if (query.scope) {
      params = params.set('scope', JSON.stringify(query.scope));
    } else {
      Object.entries(query.filters ?? {}).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== '') {
          params = params.set(key, String(value));
        }
      });
    }

    return this.http.get<ReportTableResult>(this.apiUrl, { params });
  }
}
