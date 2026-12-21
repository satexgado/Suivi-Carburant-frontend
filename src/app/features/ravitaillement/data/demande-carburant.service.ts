import { Injectable } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';
import {
  BatchValidateResult,
  DemandeCarburant,
  DemandeCarburantFilter,
  DemandeCarburantPayload,
  RejectDemandePayload,
  ValidateDemandePayload,
} from '../../../core/models/ravitaillement/demande-carburant.model';
import { Anomalie } from '../../../core/models/ravitaillement/anomalie.model';
import { SaisieContext } from '../../../core/models/ravitaillement/saisie-context.model';
import { RegularisationLink, RegularisationPreview, RegularisationProposals, RegularisationResult } from '../../../core/models/ravitaillement/regularisation.model';
import { ValidationInsight } from '../../../core/models/ravitaillement/validation-insight.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { ApiError } from '../../../core/models/common/api-response.model';

/** GET /demandes-carburant/pending — a page of the queue plus counts over the WHOLE queue. */
export interface PendingListResponse extends PaginatedResponse<DemandeCarburant> {
  counts: { toutes: number; sans_anomalie: number; avec_anomalie: number };
}

/** GET /demandes-carburant — a page, plus the totals of the WHOLE filtered selection and the per-day figures of the days on the page. */
export interface HistoriqueListResponse extends PaginatedResponse<DemandeCarburant> {
  /** `exportCount`: the lines "Exporter N demandes" produces — the selection without its rejected demandes, unless the statut filter asks for them. */
  totals: { count: number; montant: number; litres: number; exportCount?: number };
  dayTotals: Record<string, { count: number; montant: number }>;
}

/** A canevas FUEL file ready to be saved. `switchedToCsv`: the selection was too big for Excel, so it came as CSV. */
export interface FuelCanevasFile {
  blob: Blob;
  filename: string;
  switchedToCsv: boolean;
}

/** Thrown by exportFuelCanevasFile() with the server's own sentence ("12 400 demandes : trop pour… Affinez la période"). */
export class FuelExportError extends Error {}

/** Ordered ids of a list plus its real size — `total` may exceed `ids.length` (capped at `limit`). */
export interface DemandeIdsContext {
  ids: number[];
  total: number;
  limit: number;
}

export interface AnomalyPreview {
  anomalies: Anomalie[];
  previousKm: number | null;
}

export interface AnomalyPreviewPayload {
  date: string;
  matricule: string;
  regionId?: number;
  siteId?: number;
  /** Typed (not picked) site name — resolved/linked server-side, see Site::resolveFor(). */
  siteNom?: string;
  kmAvant: number;
  montant: number;
  typeCarburant?: 'essence' | 'gasoil';
  hasPhotoCompteur?: boolean;
  hasPhotoFacture?: boolean;
  /** The demande being modified: it is already stored, so it must not count as its own previous reading. */
  excludeDemandeId?: number;
}

@Injectable({ providedIn: 'root' })
export class DemandeCarburantService extends BaseApiService {
  protected readonly resourcePath = 'demandes-carburant';

  list(filter?: DemandeCarburantFilter): Observable<HistoriqueListResponse> {
    return this.getList<DemandeCarburant>(filter) as Observable<HistoriqueListResponse>;
  }

  /** Size of each Historique view tab, computed by the server with the same filters as the list itself. */
  viewCounts(views: { id: string; filters: Partial<DemandeCarburantFilter> }[]): Observable<Record<string, number>> {
    return this.http
      .post<{ counts: Record<string, number> }>(`${this.resourceUrl()}/counts`, { views })
      .pipe(map((response) => response.counts));
  }

  pendingList(filter?: DemandeCarburantFilter): Observable<PendingListResponse> {
    return this.http.get<PendingListResponse>(`${this.resourceUrl()}/pending`, {
      params: this.toHttpParams(filter),
    });
  }

  /** Ordered ids of the filtered Historique list (capped server-side) — the detail page's "N sur M" context. Silent on failure. */
  ids(filter?: Record<string, unknown>): Observable<DemandeIdsContext> {
    return this.http.get<DemandeIdsContext>(`${this.resourceUrl()}/ids`, {
      params: this.toHttpParams(filter),
      headers: { [SKIP_ERROR_HANDLING]: '1' },
    });
  }

  /** Same, for the Validation queue (same sort/anomaly params as pendingList()). */
  pendingIds(filter?: Record<string, unknown>): Observable<DemandeIdsContext> {
    return this.http.get<DemandeIdsContext>(`${this.resourceUrl()}/pending/ids`, {
      params: this.toHttpParams(filter),
      headers: { [SKIP_ERROR_HANDLING]: '1' },
    });
  }

  /** Ids of every pending demande without anomaly (capped server-side) and their total montant — "Valider les N · montant". */
  pendingCompliantIds(filter?: Record<string, unknown>): Observable<{ ids: number[]; total: number; limit: number; montantTotal: number }> {
    return this.http.get<{ ids: number[]; total: number; limit: number; montantTotal: number }>(`${this.resourceUrl()}/pending/compliant-ids`, {
      params: this.toHttpParams(filter),
    });
  }

  /** The analysis behind the Validation screen's Analyse view (series + one sentence per anomaly). Silent on failure: the view falls back to the anomaly's own sentence. */
  insight(id: number): Observable<ValidationInsight> {
    return this.http.get<ValidationInsight>(`${this.url(id)}/insight`, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  /** "Canevas FUEL" export (see plan addendum 3) — same filters as the current Historique view. `csv`: streamed, for big selections. */
  exportFuelCanevas(filter?: DemandeCarburantFilter, format: 'xlsx' | 'csv' = 'xlsx'): Observable<Blob> {
    return this.http.get(`${this.resourceUrl()}/export-fuel`, {
      params: this.toHttpParams({ ...filter, format }),
      responseType: 'blob',
      headers: { [SKIP_ERROR_HANDLING]: '1' },
    });
  }

  /**
   * The canevas FUEL as a file: Excel by default; when the selection is too big for a workbook the server answers 422 with
   * `suggestion: 'csv'` and the CSV is fetched instead (no dead end for the user). Any other refusal — beyond even the
   * CSV limit — becomes a FuelExportError carrying the server's sentence, to show as is.
   */
  exportFuelCanevasFile(filter?: DemandeCarburantFilter): Observable<FuelCanevasFile> {
    return this.exportFuelCanevas(filter, 'xlsx').pipe(
      map((blob): FuelCanevasFile => ({ blob, filename: 'fuel_export.xlsx', switchedToCsv: false })),
      catchError((error: ApiError) => {
        if (error?.status !== 422) {
          return throwError(() => error);
        }
        if (error.details?.['suggestion'] === 'csv') {
          return this.exportFuelCanevas(filter, 'csv').pipe(map((blob): FuelCanevasFile => ({ blob, filename: 'fuel_export.csv', switchedToCsv: true })));
        }
        return throwError(() => new FuelExportError(error.message));
      }),
    );
  }

  get(id: number): Observable<DemandeCarburant> {
    return this.getOne<DemandeCarburant>(id);
  }

  createOne(payload: DemandeCarburantPayload): Observable<DemandeCarburant> {
    return this.create<DemandeCarburant, FormData>(this.toFormData(payload));
  }

  /**
   * Modifies a demande (DemandeCarburantController::update): the same multipart body as the creation, sent as a POST with
   * `_method=PUT` (PHP only reads files from a POST). `updatedAt` is the moment the form was opened on: the server answers 409
   * when somebody changed the demande since. A photo is only replaced when a new file is sent. Failures are toasted once by the
   * global HTTP interceptor with the server's own sentence.
   */
  updateOne(id: number, payload: DemandeCarburantPayload, updatedAt?: string): Observable<DemandeCarburant> {
    const formData = this.toFormData(payload);
    formData.append('_method', 'PUT');
    return this.http.post<DemandeCarburant>(this.url(id), formData, { headers: updatedAt ? { 'If-Unmodified-Since': updatedAt } : {} });
  }

  private toFormData(payload: DemandeCarburantPayload): FormData {
    const formData = new FormData();
    formData.append('date', payload.date);
    formData.append('matricule', payload.matricule);
    formData.append('chauffeur', payload.chauffeur);
    formData.append('regionId', String(payload.regionId));
    if (payload.siteId !== undefined) {
      formData.append('siteId', String(payload.siteId));
    }
    if (payload.siteNom) {
      formData.append('siteNom', payload.siteNom);
    }
    formData.append('projetId', String(payload.projetId));
    formData.append('motif', payload.motif);
    formData.append('kmAvant', String(payload.kmAvant));
    formData.append('montant', String(payload.montant));
    // Sent even when empty: that is how an edit clears it.
    if (payload.justification !== undefined) {
      formData.append('justification', payload.justification);
    }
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
    return formData;
  }

  previewAnomalies(payload: AnomalyPreviewPayload): Observable<AnomalyPreview> {
    return this.http.post<AnomalyPreview>(`${this.resourceUrl()}/preview-anomalies`, payload);
  }

  /**
   * What history says about a matricule and/or a chauffeur (usual chauffeur, place, projet, motif, last reading…) plus
   * the user's own last demande — the Saisie form's autofill. A convenience: a failure is silent, the form just works
   * without suggestions.
   */
  context(params: { matricule?: string; chauffeur?: string } = {}): Observable<SaisieContext> {
    const query: Record<string, string> = {};
    if (params.matricule) query['matricule'] = params.matricule;
    if (params.chauffeur) query['chauffeur'] = params.chauffeur;
    return this.http.get<SaisieContext>(`${this.resourceUrl()}/context`, { params: query, headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  /** Definitive deletion, full access only (any statut) — see DemandeCarburantController::destroy(). */
  delete(id: number): Observable<void> {
    return this.remove(id);
  }

  validateDemande(id: number, payload: ValidateDemandePayload = {}): Observable<DemandeCarburant> {
    return this.http.post<DemandeCarburant>(`${this.url(id)}/validate`, payload);
  }

  /** V3 — batch-validate only ever succeeds for en_attente demandes with zero anomalies; everything else comes back in `skipped` rather than failing the whole call. */
  validateBatch(ids: number[]): Observable<BatchValidateResult> {
    return this.http.post<BatchValidateResult>(`${this.resourceUrl()}/validate-batch`, { ids });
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

  /** Régularisation « en un geste »: the record that clearly matches each free-text matricule / name, and the ones to choose. */
  regularisationProposals(): Observable<RegularisationProposals> {
    return this.http.get<RegularisationProposals>(`${this.resourceUrl()}/regularisation`, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  regularisationPreview(links: { kind: string; value: string }[]): Observable<RegularisationPreview> {
    return this.http.post<RegularisationPreview>(`${this.resourceUrl()}/regularisation/preview`, { links });
  }

  /** Links every unlinked demande typed with each value to the chosen record, all or nothing. */
  applyRegularisation(links: RegularisationLink[]): Observable<RegularisationResult> {
    return this.http.post<RegularisationResult>(`${this.resourceUrl()}/regularisation/apply`, { links });
  }
}
