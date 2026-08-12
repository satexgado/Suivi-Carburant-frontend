import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';

export interface PortalVehicleFilter {
  titulaire_id?: number;
}

/** Client-portal vehicle access — flat, unpaginated (a client's own fleet is small), scoped server-side to the authenticated user's client_id. */
@Injectable({ providedIn: 'root' })
export class PortalVehicleService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  list(filter?: PortalVehicleFilter): Observable<Vehicle[]> {
    return this.http.get<Vehicle[]>(`${this.apiUrl}/portal/vehicles`, { params: { ...filter } });
  }

  createOne(payload: Partial<Vehicle>): Observable<Vehicle> {
    return this.http.post<Vehicle>(`${this.apiUrl}/portal/vehicles`, payload);
  }

  /**
   * Attaches an échéance (carte grise/assurance/contrôle technique) directly to a
   * vehicle — no dossier, no staff validation (see PortalVehicleController::attachDocument).
   * Either a new file or an existing library file (`fichierId`, "Depuis mon coffre").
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
      return this.http.post<Vehicle>(`${this.apiUrl}/portal/vehicles/${vehicleId}/documents`, formData);
    }
    return this.http.post<Vehicle>(`${this.apiUrl}/portal/vehicles/${vehicleId}/documents`, {
      documentTypeId: payload.documentTypeId,
      dateExpiration: payload.dateExpiration,
      fichierId: payload.fichierId,
    });
  }
}
