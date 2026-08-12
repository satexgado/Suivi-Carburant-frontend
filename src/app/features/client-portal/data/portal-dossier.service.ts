import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Dossier, DossierDocument } from '../../../core/models/dossier/dossier.model';
import { BaseFilter } from '../../../core/models/common/base-filter.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

export interface PortalDossierFilter extends BaseFilter {
  vehicle_id?: number;
  titulaire_id?: number;
}

/** Average processing time of finalized dossiers for one process template (all clients, aggregate only). */
export interface AverageDuration {
  processTemplateId: number;
  avgDays: number;
  sampleSize: number;
}

/**
 * Client-portal dossier access — resourcePath happens to make BaseApiService
 * fit here (unlike DossierWorkflowService), since /portal/dossiers is a real
 * scoped collection, just automatically filtered server-side to the
 * authenticated client's own client_id.
 */
@Injectable({ providedIn: 'root' })
export class PortalDossierService extends BaseApiService {
  protected readonly resourcePath = 'portal/dossiers';

  list(filter?: PortalDossierFilter): Observable<PaginatedResponse<Dossier>> {
    return this.getList<Dossier>(filter);
  }

  averageDurations(): Observable<{ data: AverageDuration[] }> {
    return this.http.get<{ data: AverageDuration[] }>(`${this.resourceUrl()}/average-durations`);
  }

  exportPdf(): Observable<Blob> {
    return this.http.get(`${this.resourceUrl()}/export-pdf`, { responseType: 'blob' });
  }

  get(id: number): Observable<Dossier> {
    return this.getOne<Dossier>(id);
  }

  createOne(payload: { vehicleId: number; processTemplateId: number }): Observable<Dossier> {
    return this.create<Dossier>(payload);
  }

  uploadDocument(dossierId: number, documentId: number, file: File): Observable<DossierDocument> {
    const formData = new FormData();
    formData.append('fichier', file);
    return this.http.post<DossierDocument>(`${this.url(dossierId)}/documents/${documentId}/upload`, formData);
  }

  /** Attaches an existing library file (from the client's own account) to a document slot — no re-upload (plan Bloc 3). */
  attachDocument(dossierId: number, documentId: number, fichierId: number): Observable<DossierDocument> {
    return this.http.post<DossierDocument>(`${this.url(dossierId)}/documents/${documentId}/attach`, { fichierId });
  }

  cancel(id: number): Observable<Dossier> {
    return this.http.post<Dossier>(`${this.url(id)}/cancel`, {});
  }
}
