import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { EquipeFilters, EquipeMateriel } from '../../../core/models/achats/equipe-materiel.model';
import { DashboardAchats, Destinataire, InventaireFilters, InventaireResponse, AjoutDuJour, LigneParcEnvoi, Materiel, MaterielEtat, MaterielParArticle, OptionsParc, ResultatParc, VerificationParc, MaterielParProjet, Mouvement, ProjetsCategories, MonMateriel, TableauMateriel } from '../../../core/models/achats/materiel.model';

/** API of the equipment once delivered (« Mon matériel », inventory, file of a piece, movements). */
@Injectable({ providedIn: 'root' })
export class MaterielService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/achats/materiel`;

  /** Movements offered to the current user and not answered yet — the badge of « Mon matériel ». */
  readonly aRepondre = signal(0);

  mon(): Observable<MonMateriel> {
    return this.http.get<MonMateriel>(`${this.base}/mon`).pipe(tap((m) => this.aRepondre.set(m.entrants.length)));
  }

  /** « Matériel par équipe »: what the members of the teams I lead hold. The same filters give the PDF. */
  equipe(filters: EquipeFilters = {}): Observable<EquipeMateriel> {
    return this.http.get<EquipeMateriel>(`${this.base}/equipe`, { params: this.equipeParams(filters) });
  }

  equipePdf(filters: EquipeFilters = {}): Observable<Blob> {
    return this.http.get(`${this.base}/equipe/pdf`, { params: this.equipeParams(filters), responseType: 'blob' });
  }

  private equipeParams(f: EquipeFilters): Record<string, string> {
    const params: Record<string, string> = {};
    if (f.equipeId) params['equipe_id'] = String(f.equipeId);
    if (f.projetId) params['projet_id'] = String(f.projetId);
    if (f.surveiller) params['surveiller'] = '1';
    return params;
  }

  /** Propose a piece held by someone I follow to another person (only the new holder answers). */
  reaffecter(materielId: number, versUserId: number, motif: string | null): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/${materielId}/reaffecter`, { vers_user_id: versUserId, motif });
  }

  /** Ask the holder, someone I follow, to give the piece back to me. */
  recuperer(materielId: number, motif: string | null): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/${materielId}/recuperer`, { motif });
  }

  inventaire(filters: InventaireFilters): Observable<InventaireResponse> {
    return this.http.get<InventaireResponse>(`${this.base}/inventaire`, { params: this.params(filters) });
  }

  /** « Matériel par projet »: every project's summary and the detail of the chosen one (the first when none is given). */
  parProjet(projetId?: number | null): Observable<MaterielParProjet> {
    return this.http.get<MaterielParProjet>(`${this.base}/par-projet`, { params: projetId ? { projet_id: String(projetId) } : {} });
  }

  /** « Matériel par article »: the articles we hold and the detail of the chosen one (the first when none is given). */
  parArticle(articleId?: number | null): Observable<MaterielParArticle> {
    return this.http.get<MaterielParArticle>(`${this.base}/par-article`, { params: articleId ? { article_id: String(articleId) } : {} });
  }

  /** « Projets × catégories »: the heat map, optionally limited to one region. */
  projetsCategories(regionId?: number | null): Observable<ProjetsCategories> {
    return this.http.get<ProjetsCategories>(`${this.base}/projets-categories`, { params: regionId ? { region_id: String(regionId) } : {} });
  }

  /** « Tableau de bord achats »: figures of a period (ISO dates, null = no bound) and of one project (null = all). */
  dashboard(from: string | null, to: string | null, projetId: number | null): Observable<DashboardAchats> {
    return this.http.get<DashboardAchats>(`${environment.apiUrl}/achats/dashboard`, { params: this.dashParams(from, to, projetId) });
  }

  exportDashboard(from: string | null, to: string | null, projetId: number | null): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/achats/dashboard/export`, { params: this.dashParams(from, to, projetId), responseType: 'blob' });
  }

  exportCommandes(from: string | null, to: string | null, projetId: number | null) {
    return this.http.get(`${environment.apiUrl}/achats/dashboard/export-commandes`, { params: this.dashParams(from, to, projetId), responseType: 'blob' });
  }

  private dashParams(from: string | null, to: string | null, projetId: number | null): Record<string, string> {
    const params: Record<string, string> = {};
    if (from) params['from'] = from;
    if (to) params['to'] = to;
    if (projetId) params['projet_id'] = String(projetId);
    return params;
  }

  tableau(): Observable<TableauMateriel> {
    return this.http.get<TableauMateriel>(`${this.base}/tableau`);
  }

  /** The CSV of the inventory with the same filters as the screen (a blob: the session cookie must go with the request). */
  exportCsv(filters: InventaireFilters): Observable<Blob> {
    return this.http.get(`${this.base}/export`, { params: this.params(filters), responseType: 'blob' });
  }

  /** The Excel sheet of the inventory with the same filters as the screen. */
  exportXlsx(filters: InventaireFilters): Observable<Blob> {
    return this.http.get(`${this.base}/export`, { params: this.params({ ...filters, format: 'xlsx' } as InventaireFilters), responseType: 'blob' });
  }

  get(id: number | string): Observable<Materiel> {
    return this.http.get<Materiel>(`${this.base}/${id}`);
  }

  destinataires(): Observable<{ data: Destinataire[] }> {
    return this.http.get<{ data: Destinataire[] }>(`${this.base}/destinataires`);
  }

  remettre(body: { materiel_id?: number; stock_id?: number; quantite?: number; vers_user_id: number; note?: string | null }): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/remise`, body);
  }

  transferer(body: { materiel_id?: number; stock_id?: number; quantite?: number; vers_user_id: number; motif?: string | null }): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/transfert`, body);
  }

  /** Several items to one person at once; the departure photos travel once (multipart). */
  transfererLot(body: FormData): Observable<{ data: Mouvement[] }> {
    return this.http.post<{ data: Mouvement[] }>(`${this.base}/transfert-lot`, body);
  }

  retournerAuStock(body: { materiel_id?: number; stock_id?: number; quantite?: number; note?: string | null }): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/retour-stock`, body);
  }

  repondre(mouvementId: number, accepter: boolean, motif: string | null): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/mouvements/${mouvementId}/reponse`, { accepter, motif });
  }

  annuler(mouvementId: number): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/mouvements/${mouvementId}/annulation`, {});
  }

  signalerEtat(id: number, body: FormData): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/${id}/etat`, body);
  }

  sortir(id: number, motif: string): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/${id}/sortie`, { motif });
  }

  /** Sends a piece to the repairer (purchasing side). */
  envoyerEnReparation(id: number, body: { motif: string; prestataire?: string | null; retourPrevu?: string | null; sousGarantie?: boolean }): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/${id}/reparation`, body);
  }

  /** The piece is back (with its new state), or declared irreparable (it then leaves the fleet). */
  retourReparation(id: number, body: { date: string; etat?: MaterielEtat | null; irreparable?: boolean; cout?: number | null; note?: string | null }): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/${id}/retour-reparation`, body);
  }

  /** The end of the warranty of one piece; null removes it. */
  modifierGarantie(id: number, garantieJusquAu: string | null): Observable<Materiel> {
    return this.http.post<Materiel>(`${this.base}/${id}/garantie`, { garantieJusquAu });
  }

  // ---- matériel existant ----

  optionsParc(): Observable<OptionsParc> {
    return this.http.get<OptionsParc>(`${this.base}/parc-existant/options`);
  }

  /** The Excel model to fill in (a blob: the session cookie must go with the request). */
  modeleParc(): Observable<Blob> {
    return this.http.get(`${this.base}/parc-existant/modele`, { responseType: 'blob' });
  }

  /** Reads and checks a file; nothing is written. */
  verifierParc(fichier: File): Observable<VerificationParc> {
    const body = new FormData();
    body.append('fichier', fichier);
    return this.http.post<VerificationParc>(`${this.base}/parc-existant/verifier`, body);
  }

  importerParc(lignes: LigneParcEnvoi[], photos: File[] = []): Observable<ResultatParc> {
    if (photos.length === 0) return this.http.post<ResultatParc>(`${this.base}/parc-existant`, { lignes });
    const body = new FormData();
    body.append('lignes', JSON.stringify(lignes));
    photos.forEach((p, i) => body.append(`photos[${i}]`, p));
    return this.http.post<ResultatParc>(`${this.base}/parc-existant`, body);
  }

  ajoutsDuJour(): Observable<{ data: AjoutDuJour[] }> {
    return this.http.get<{ data: AjoutDuJour[] }>(`${this.base}/parc-existant/aujourdhui`);
  }

  /** A holder declares what became of a consumable: used on a site, or lost / damaged (the quantity leaves his stock). */
  declarerUtilisation(body: FormData): Observable<Mouvement> {
    return this.http.post<Mouvement>(`${this.base}/utilisation`, body);
  }

  /** Takes back a piece added by mistake (refused once it has had a movement). */
  retirerEntree(id: number): Observable<{ retiree: boolean }> {
    return this.http.delete<{ retiree: boolean }>(`${this.base}/${id}/entree`);
  }

  private params(filters: InventaireFilters): Record<string, string> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') params[key] = String(value);
    }
    return params;
  }
}
