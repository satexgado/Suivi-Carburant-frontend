import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Dossier, DossierDocument, DocumentStatus } from '../../../core/models/dossier/dossier.model';
import { ProcessStep } from '../../../core/models/process-template/process-template.model';

/** Result of syncFromTemplate() — mirrors SyncResult's success shape (blocked cases arrive as an HTTP 422 error instead). */
export interface DossierSyncResult {
  documentsAdded: number;
  documentsUpdated: number;
}

/**
 * Business actions on a dossier — separate from DossierService's plain CRUD
 * because these have side effects (status transitions, audit events) rather
 * than being generic field updates, and operate on sub-resource URLs that
 * don't fit BaseApiService's single-resourcePath shape.
 */
@Injectable({ providedIn: 'root' })
export class DossierWorkflowService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  /** Optimistic-lock header — sent only when the caller passes the dossier's currently-loaded
   * updatedAt, so the server can reject with a 409 if someone else modified it meanwhile
   * (guardOptimisticLock() on the backend). Omitted entirely when not provided. */
  private lockHeaders(expectedUpdatedAt?: string): { [header: string]: string } | undefined {
    return expectedUpdatedAt ? { 'If-Unmodified-Since': expectedUpdatedAt } : undefined;
  }

  advance(dossierId: number, expectedUpdatedAt?: string): Observable<Dossier> {
    return this.http.post<Dossier>(`${this.apiUrl}/dossiers/${dossierId}/advance`, {}, { headers: this.lockHeaders(expectedUpdatedAt) });
  }

  assign(dossierId: number, assigneeId: number, expectedUpdatedAt?: string): Observable<Dossier> {
    return this.http.post<Dossier>(
      `${this.apiUrl}/dossiers/${dossierId}/assign`,
      { assigneeId },
      { headers: this.lockHeaders(expectedUpdatedAt) }
    );
  }

  cancel(dossierId: number, expectedUpdatedAt?: string): Observable<Dossier> {
    return this.http.post<Dossier>(`${this.apiUrl}/dossiers/${dossierId}/cancel`, {}, { headers: this.lockHeaders(expectedUpdatedAt) });
  }

  reject(dossierId: number, motif: string, expectedUpdatedAt?: string): Observable<Dossier> {
    return this.http.post<Dossier>(
      `${this.apiUrl}/dossiers/${dossierId}/reject`,
      { motif },
      { headers: this.lockHeaders(expectedUpdatedAt) }
    );
  }

  confirmPrix(dossierId: number, prix: number, expectedUpdatedAt?: string): Observable<Dossier> {
    return this.http.post<Dossier>(
      `${this.apiUrl}/dossiers/${dossierId}/confirm-prix`,
      { prix },
      { headers: this.lockHeaders(expectedUpdatedAt) }
    );
  }

  /** Admin-only (server-side: hasFullAccess()) — jump directly to any étape, including backward or reopening a closed dossier. */
  setEtape(dossierId: number, etapeCode: string, expectedUpdatedAt?: string): Observable<Dossier> {
    return this.http.post<Dossier>(
      `${this.apiUrl}/dossiers/${dossierId}/set-etape`,
      { etapeCode },
      { headers: this.lockHeaders(expectedUpdatedAt) }
    );
  }

  /** Admin-only (hasFullAccess()) — replace this dossier's OWN frozen étapes, independent from its process template. */
  updateEtapesSnapshot(dossierId: number, etapes: ProcessStep[], expectedUpdatedAt?: string): Observable<Dossier> {
    return this.http.patch<Dossier>(
      `${this.apiUrl}/dossiers/${dossierId}/etapes-snapshot`,
      { etapes },
      { headers: this.lockHeaders(expectedUpdatedAt) }
    );
  }

  /** Admin-only — resync this dossier's frozen étapes/pièces from its process template's CURRENT version. Never removes an existing document slot. */
  syncFromTemplate(dossierId: number, expectedUpdatedAt?: string): Observable<Dossier & DossierSyncResult> {
    return this.http.post<Dossier & DossierSyncResult>(
      `${this.apiUrl}/dossiers/${dossierId}/sync-from-template`,
      {},
      { headers: this.lockHeaders(expectedUpdatedAt) }
    );
  }

  /** Admin-only — add a new document slot to this dossier's own frozen requirements. */
  addDocumentSlot(dossierId: number, documentTypeId: number, obligatoire: boolean, etapeCode: string | null): Observable<DossierDocument> {
    return this.http.post<DossierDocument>(`${this.apiUrl}/dossiers/${dossierId}/documents`, {
      documentTypeId,
      obligatoire,
      etapeCode,
    });
  }

  /** Admin-only — remove a document slot entirely. Blocked (422) server-side if a file is already attached. */
  removeDocumentSlot(dossierId: number, documentId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/dossiers/${dossierId}/documents/${documentId}`);
  }

  downloadInvoice(dossierId: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/dossiers/${dossierId}/facture`, { responseType: 'blob' });
  }

  uploadDocument(dossierId: number, documentId: number, file: File): Observable<DossierDocument> {
    const formData = new FormData();
    formData.append('fichier', file);
    return this.http.post<DossierDocument>(
      `${this.apiUrl}/dossiers/${dossierId}/documents/${documentId}/upload`,
      formData
    );
  }

  /** Attaches an existing library file to a document slot — no re-upload, no duplicated storage (plan Bloc 3). */
  attachDocument(dossierId: number, documentId: number, fichierId: number): Observable<DossierDocument> {
    return this.http.post<DossierDocument>(
      `${this.apiUrl}/dossiers/${dossierId}/documents/${documentId}/attach`,
      { fichierId }
    );
  }

  /** Removes only the link — the library file itself stays available elsewhere (plan Bloc 4's default deletion action). */
  detachDocument(dossierId: number, documentId: number): Observable<DossierDocument> {
    return this.http.delete<DossierDocument>(`${this.apiUrl}/dossiers/${dossierId}/documents/${documentId}/fichier`);
  }

  validateDocument(
    dossierId: number,
    documentId: number,
    statut: DocumentStatus,
    commentaire?: string,
    dateExpiration?: string
  ): Observable<DossierDocument> {
    return this.http.patch<DossierDocument>(
      `${this.apiUrl}/dossiers/${dossierId}/documents/${documentId}/validate`,
      { statut, commentaire, dateExpiration: dateExpiration || null }
    );
  }
}
