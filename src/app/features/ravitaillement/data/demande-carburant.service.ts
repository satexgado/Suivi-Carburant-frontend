import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';
import {
  DemandeCarburant,
  DemandeCarburantFilter,
  DemandeCarburantPayload,
  RejectDemandePayload,
} from '../../../core/models/ravitaillement/demande-carburant.model';
import { Anomalie } from '../../../core/models/ravitaillement/anomalie.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

export interface AnomalyPreview {
  anomalies: Anomalie[];
  previousKm: number | null;
}

export interface AnomalyPreviewPayload {
  date: string;
  matricule: string;
  regionId?: number;
  siteId?: number;
  kmAvant: number;
  kmAParcourir: number;
  montant: number;
  typeCarburant?: 'essence' | 'gasoil';
  hasPhotoCompteur?: boolean;
  hasPhotoFacture?: boolean;
}

@Injectable({ providedIn: 'root' })
export class DemandeCarburantService extends BaseApiService {
  protected readonly resourcePath = 'demandes-carburant';

  list(filter?: DemandeCarburantFilter): Observable<PaginatedResponse<DemandeCarburant>> {
    return this.getList<DemandeCarburant>(filter);
  }

  pendingList(filter?: DemandeCarburantFilter): Observable<PaginatedResponse<DemandeCarburant>> {
    return this.trackLoading(
      this.http.get<PaginatedResponse<DemandeCarburant>>(`${this.resourceUrl()}/pending`, {
        params: this.toHttpParams(filter),
      })
    );
  }

  /** "Canevas FUEL" export (see plan addendum 3) — same filters as the current Historique view. */
  exportFuelCanevas(filter?: DemandeCarburantFilter): Observable<Blob> {
    return this.http.get(`${this.resourceUrl()}/export-fuel`, {
      params: this.toHttpParams(filter),
      responseType: 'blob',
    });
  }

  /** "Canevas Team" export (see plan addendum 5) — chauffeur × zone × jour grid for the given month. */
  exportTeamCanevas(month: number, year: number): Observable<Blob> {
    return this.http.get(`${this.resourceUrl()}/export-team`, {
      params: { month, year },
      responseType: 'blob',
    });
  }

  get(id: number): Observable<DemandeCarburant> {
    return this.getOne<DemandeCarburant>(id);
  }

  createOne(payload: DemandeCarburantPayload): Observable<DemandeCarburant> {
    const formData = new FormData();
    formData.append('date', payload.date);
    formData.append('matricule', payload.matricule);
    formData.append('chauffeur', payload.chauffeur);
    formData.append('regionId', String(payload.regionId));
    formData.append('siteId', String(payload.siteId));
    formData.append('projetId', String(payload.projetId));
    formData.append('motif', payload.motif);
    formData.append('kmAvant', String(payload.kmAvant));
    formData.append('kmAParcourir', String(payload.kmAParcourir));
    formData.append('montant', String(payload.montant));
    if (payload.typeCarburant) {
      formData.append('typeCarburant', payload.typeCarburant);
    }
    if (payload.photoCompteur) {
      formData.append('photoCompteur', payload.photoCompteur);
    }
    if (payload.photoFacture) {
      formData.append('photoFacture', payload.photoFacture);
    }
    for (const document of payload.documents ?? []) {
      formData.append(`documents[${document.documentTypeId}]`, document.file);
    }
    return this.create<DemandeCarburant, FormData>(formData);
  }

  previewAnomalies(payload: AnomalyPreviewPayload): Observable<AnomalyPreview> {
    return this.http.post<AnomalyPreview>(`${this.resourceUrl()}/preview-anomalies`, payload);
  }

  validateDemande(id: number): Observable<DemandeCarburant> {
    return this.http.post<DemandeCarburant>(`${this.url(id)}/validate`, {});
  }

  reject(id: number, payload: RejectDemandePayload): Observable<DemandeCarburant> {
    return this.http.post<DemandeCarburant>(`${this.url(id)}/reject`, payload);
  }

  updatePrixLitre(id: number, prixLitre: number): Observable<DemandeCarburant> {
    return this.http.patch<DemandeCarburant>(`${this.url(id)}/prix-litre`, { prixLitre });
  }

  /**
   * `skipErrorHandling`: set by vehicle-form/chauffeur-form's auto-link-after-creation call —
   * the vehicle/chauffeur's own creation may already have retroactively reattached this demande
   * by matching matricule/nom (see CreateVehicleAction / ChauffeurController::store()), which
   * makes this explicit link redundant and rejected with a 422 that isn't a real failure to
   * report. The manual "Lier un véhicule/chauffeur existant" flow on detail.component.ts leaves
   * this false — there, a rejection is genuine user-facing feedback.
   */
  linkVehicle(id: number, vehicleId: number, skipErrorHandling = false): Observable<DemandeCarburant> {
    const headers = skipErrorHandling ? { [SKIP_ERROR_HANDLING]: '1' } : undefined;
    return this.http.patch<DemandeCarburant>(`${this.url(id)}/vehicle`, { vehicleId }, { headers });
  }

  linkChauffeur(id: number, chauffeurId: number, skipErrorHandling = false): Observable<DemandeCarburant> {
    const headers = skipErrorHandling ? { [SKIP_ERROR_HANDLING]: '1' } : undefined;
    return this.http.patch<DemandeCarburant>(`${this.url(id)}/chauffeur`, { chauffeurId }, { headers });
  }
}
