import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService, RequestOptions } from '../../../core/services/http/base-api.service';
import { Vehicle, VehicleConsumption } from '../../../core/models/vehicle/vehicle.model';
import { VehicleFilter } from '../../../core/models/vehicle/vehicle-filter.model';
import { VehicleOverview } from '../../../core/models/vehicle/vehicle-overview.model';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class VehicleService extends BaseApiService {
  protected readonly resourcePath = 'vehicles';

  list(filter?: VehicleFilter): Observable<PaginatedResponse<Vehicle>> {
    return this.getList<Vehicle>(filter);
  }

  /** ds-searchable-select suggestions for the Saisie form's Matricule field. */
  suggestions(): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`);
  }

  get(id: number, options?: RequestOptions): Observable<Vehicle> {
    return this.getOne<Vehicle>(id, options);
  }

  createOne(payload: Partial<Vehicle>): Observable<Vehicle> {
    return this.create<Vehicle>(payload);
  }

  updateOne(id: number, payload: Partial<Vehicle>, expectedUpdatedAt?: string): Observable<Vehicle> {
    return this.update<Vehicle>(id, payload, { ifUnmodifiedSince: expectedUpdatedAt });
  }

  /** Quick activate/deactivate toggle (list/detail screens) — bypasses the full edit form. */
  updateActif(id: number, actif: boolean): Observable<Vehicle> {
    return this.http.patch<Vehicle>(`${this.url(id)}/actif`, { actif });
  }

  /** "Fiche de consommation" aggregate for the vehicle detail page. */
  getConsumption(id: number): Observable<VehicleConsumption> {
    return this.http.get<VehicleConsumption>(`${this.url(id)}/consumption`);
  }

  /** The figures of the detail page (last reading, consumption vs threshold, spend, anomalies, latest pleins, drivers, summary). */
  getOverview(id: number): Observable<VehicleOverview> {
    return this.http.get<VehicleOverview>(`${this.url(id)}/overview`, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
