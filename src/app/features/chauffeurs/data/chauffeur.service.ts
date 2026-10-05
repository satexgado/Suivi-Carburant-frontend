import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BaseApiService, RequestOptions } from '../../../core/services/http/base-api.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { VehicleConsumption } from '../../../core/models/vehicle/vehicle.model';
import { ChauffeurFilter } from '../../../core/models/chauffeur/chauffeur-filter.model';
import { ChauffeurOverview } from '../../../core/models/chauffeur/chauffeur-overview.model';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class ChauffeurService extends BaseApiService {
  protected readonly resourcePath = 'chauffeurs';

  list(filter?: ChauffeurFilter): Observable<PaginatedResponse<Chauffeur>> {
    return this.getList<Chauffeur>(filter);
  }

  /** ds-searchable-select suggestions for the Saisie form's Chauffeur field. */
  suggestions(): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`);
  }

  get(id: number, options?: RequestOptions): Observable<Chauffeur> {
    return this.getOne<Chauffeur>(id, options);
  }

  /** "Fiche de consommation" aggregate for the chauffeur detail page (same shape as the vehicle one). */
  getConsumption(id: number): Observable<VehicleConsumption> {
    return this.http.get<VehicleConsumption>(`${this.url(id)}/consumption`);
  }

  createOne(payload: Partial<Chauffeur>): Observable<Chauffeur> {
    return this.create<Chauffeur>(payload);
  }

  updateOne(id: number, payload: Partial<Chauffeur>, expectedUpdatedAt?: string): Observable<Chauffeur> {
    return this.update<Chauffeur>(id, payload, { ifUnmodifiedSince: expectedUpdatedAt });
  }

  /** Quick activate/deactivate toggle (list/detail screens) — bypasses the full edit form. */
  updateActif(id: number, actif: boolean): Observable<Chauffeur> {
    return this.http.patch<Chauffeur>(`${this.url(id)}/actif`, { actif });
  }

  /** The figures of the detail page (pleins, spend, consumption, missing invoices, vehicles driven, summary). */
  getOverview(id: number): Observable<ChauffeurOverview> {
    return this.http.get<ChauffeurOverview>(`${this.url(id)}/overview`, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }

  /** Excel export of the list (full access only): the filtered results as shown, or everything with `all`. */
  exportData(filters: object = {}, all = false): Observable<Blob> {
    let params = new HttpParams();
    if (all) {
      params = params.set('all', '1');
    }
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(key, String(value));
      }
    });
    return this.http.get(`${this.resourceUrl()}/export`, { params, responseType: 'blob' });
  }
}
