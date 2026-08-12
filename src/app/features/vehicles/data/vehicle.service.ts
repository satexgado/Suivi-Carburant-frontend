import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService, RequestOptions } from '../../../core/services/http/base-api.service';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { VehicleFilter } from '../../../core/models/vehicle/vehicle-filter.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class VehicleService extends BaseApiService {
  protected readonly resourcePath = 'vehicles';

  list(filter?: VehicleFilter): Observable<PaginatedResponse<Vehicle>> {
    return this.getList<Vehicle>(filter);
  }

  /** ds-searchable-select suggestions (Bloc 1ter) — "récents"/"fréquents" vehicles for the current user, optionally scoped to one client. */
  suggestions(clientId?: number): Observable<SearchableSelectSuggestions> {
    const params = clientId ? this.toHttpParams({ client_id: clientId }) : undefined;
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`, { params });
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

  delete(id: number): Observable<void> {
    return this.remove(id);
  }

  /**
   * Staff-side équivalent of PortalVehicleService.attachDocument() — attaches
   * or refreshes one of the vehicle's 3 échéance documents (see
   * VehicleController::attachDocument). Either a new file or an existing
   * library file (`fichierId`).
   */
  attachDocument(
    vehicleId: number,
    payload:
      | { documentTypeId: number; dateExpiration: string; file: File }
      | { documentTypeId: number; dateExpiration: string; fichierId: number }
  ): Observable<Vehicle> {
    if ('file' in payload) {
      const formData = new FormData();
      formData.append('documentTypeId', String(payload.documentTypeId));
      formData.append('dateExpiration', payload.dateExpiration);
      formData.append('fichier', payload.file);
      return this.http.post<Vehicle>(`${this.resourceUrl()}/${vehicleId}/documents`, formData);
    }
    return this.http.post<Vehicle>(`${this.resourceUrl()}/${vehicleId}/documents`, {
      documentTypeId: payload.documentTypeId,
      dateExpiration: payload.dateExpiration,
      fichierId: payload.fichierId,
    });
  }
}
