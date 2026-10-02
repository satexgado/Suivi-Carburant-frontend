import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';
import { DemandeIdsContext } from './demande-carburant.service';

export interface AnomalyCounts {
  total: number;
  byType: Record<AnomalyType, number>;
  bySeverite: { haute: number; moyenne: number };
  /** Status tabs' counts — follow the optional egion_id / 	ype passed to counts(). */
  byStatut: { en_attente: number; traitees: number; toutes: number };
}

@Injectable({ providedIn: 'root' })
export class AnomalieService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  index(params: { type?: AnomalyType; statut?: string; severite?: 'haute' | 'moyenne'; region_id?: number; page?: number; per_page?: number } = {}): Observable<PaginatedResponse<DemandeCarburant>> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<PaginatedResponse<DemandeCarburant>>(`${this.apiUrl}/anomalies`, { params: httpParams });
  }

  /** Ordered ids of the filtered list (capped server-side) — the detail page's "N sur M" context. Silent on failure. */
  ids(params: Record<string, string | number | boolean | undefined> = {}): Observable<DemandeIdsContext> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<DemandeIdsContext>(`${this.apiUrl}/anomalies/ids`, { params: httpParams, headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  counts(params: { type?: AnomalyType; region_id?: number } = {}): Observable<AnomalyCounts> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<AnomalyCounts>(`${this.apiUrl}/anomalies/counts`, { params: httpParams });
  }
}
