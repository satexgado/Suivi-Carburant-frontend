import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { DemandeFilters, DemandeListResponse, DemandeMateriel, DemandeOptions, TraitementCompteurs } from '../../../core/models/achats/demande-materiel.model';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';

/** API of the requests of equipment (« Achats et matériel »). Also holds the count behind the « Traitement » badge of the sidebar. */
@Injectable({ providedIn: 'root' })
export class DemandesService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/achats/demandes`;

  /** What waits for the current user in « Traitement » — shown as the sidebar badge. */
  readonly traitementCount = signal(0);

  list(filters: DemandeFilters): Observable<DemandeListResponse> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '' && value !== false) params[key] = value === true ? '1' : String(value);
    }
    return this.http.get<DemandeListResponse>(this.base, { params });
  }

  /** Ordered ids of a filtered list (same filters and sort as `list`) — « 4 sur 23 » and ↑/↓ on the request's page. Silent on failure. */
  ids(filters: Record<string, unknown>): Observable<{ ids: number[]; total: number; limit: number }> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '' && value !== false) params[key] = value === true ? '1' : String(value);
    }
    return this.http.get<{ ids: number[]; total: number; limit: number }>(`${this.base}/ids`, { params, headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  options(): Observable<DemandeOptions> {
    return this.http.get<DemandeOptions>(`${this.base}/options`);
  }

  get(id: number | string): Observable<DemandeMateriel> {
    return this.http.get<DemandeMateriel>(`${this.base}/${id}`);
  }

  create(body: FormData): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(this.base, body);
  }

  decideBesoin(id: number, decision: 'valider' | 'rejeter', commentaire: string): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/besoin`, { decision, commentaire: commentaire || null }).pipe(tap(() => this.refreshCounts()));
  }

  estimer(id: number, lignes: { id: number; prixEstime: number; fournisseur: string | null; articleId: number | null }[]): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/estimation`, { lignes }).pipe(tap(() => this.refreshCounts()));
  }

  demanderPrecision(id: number, message: string): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/precision`, { message });
  }

  decidePrix(id: number, decision: 'valider' | 'renvoyer' | 'rejeter', commentaire: string): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/prix`, { decision, commentaire: commentaire || null }).pipe(tap(() => this.refreshCounts()));
  }

  /** The real prices, with (optionally) the purchase order: number, real supplier, date and document (multipart when a file is sent). */
  saisirPrixReels(
    id: number,
    lignes: { id: number; prixReel: number }[],
    commande: { numero?: string | null; fournisseur?: string | null; date?: string | null; bonCommande?: File | null } = {},
  ): Observable<DemandeMateriel> {
    const hasCommande = !!(commande.numero || commande.fournisseur || commande.date || commande.bonCommande);
    if (!hasCommande) {
      return this.http.put<DemandeMateriel>(`${this.base}/${id}/prix-reels`, { lignes }).pipe(tap(() => this.refreshCounts()));
    }
    const body = new FormData();
    lignes.forEach((l, i) => {
      body.append(`lignes[${i}][id]`, String(l.id));
      body.append(`lignes[${i}][prixReel]`, String(l.prixReel));
    });
    if (commande.numero) body.append('numeroCommande', commande.numero);
    if (commande.fournisseur) body.append('fournisseurReel', commande.fournisseur);
    if (commande.date) body.append('dateCommande', commande.date);
    if (commande.bonCommande) body.append('bonCommande', commande.bonCommande);
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/prix-reels`, body).pipe(tap(() => this.refreshCounts()));
  }

  /** Attaches the purchase order or a supplier invoice (PDF or photo, 10 MB) until the request is closed. */
  ajouterJustificatif(id: number, body: { type: 'bon_commande' | 'facture'; fichier: File; numero?: string | null; date?: string | null }): Observable<DemandeMateriel> {
    const form = new FormData();
    form.append('type', body.type);
    form.append('fichier', body.fichier);
    if (body.numero) form.append('numero', body.numero);
    if (body.date) form.append('date', body.date);
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/justificatifs`, form).pipe(tap(() => this.refreshCounts()));
  }

  livraison(
    id: number,
    ligneId: number,
    body: { statut: 'livre' | 'non_livre'; date?: string | null; motif?: string | null; resteOuvert?: boolean },
  ): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/lignes/${ligneId}/livraison`, body).pipe(tap(() => this.refreshCounts()));
  }

  /** One reception (partial or complete): quantity and the state of what arrived (good + average + bad = quantity). */
  recevoir(id: number, ligneId: number, body: { date: string; quantite: number; bon: number; moyen: number; mauvais: number; note?: string | null; garantie_mois?: number | null }): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/lignes/${ligneId}/receptions`, body).pipe(tap(() => this.refreshCounts()));
  }

  annulerReception(id: number, ligneId: number, receptionId: number): Observable<DemandeMateriel> {
    return this.http.delete<DemandeMateriel>(`${this.base}/${id}/lignes/${ligneId}/receptions/${receptionId}`).pipe(tap(() => this.refreshCounts()));
  }

  /** What is still expected on the line will never come. */
  abandonnerReste(id: number, ligneId: number, motif: string): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/lignes/${ligneId}/abandon`, { motif }).pipe(tap(() => this.refreshCounts()));
  }

  cloturer(id: number): Observable<DemandeMateriel> {
    return this.http.post<DemandeMateriel>(`${this.base}/${id}/cloture`, {}).pipe(tap(() => this.refreshCounts()));
  }

  compteurs(): Observable<TraitementCompteurs> {
    return this.http.get<TraitementCompteurs>(`${this.base}/compteurs`, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  /** Re-reads the badge. Safe for any account: the endpoint answers every authenticated user (an empty list when nothing is theirs). */
  refreshCounts(): void {
    this.compteurs().subscribe({ next: (c) => this.traitementCount.set(c.total), error: () => undefined });
  }
}
