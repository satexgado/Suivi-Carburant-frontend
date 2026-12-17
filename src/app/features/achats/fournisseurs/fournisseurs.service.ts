import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';

export interface Fournisseur {
  id: number;
  nom: string;
  contact: string | null;
  telephone: string | null;
  actif: boolean;
  categories: { id: number; nom: string }[];
  commandes: number;
  delaiMoyen: number | null;
  /** Absent without `materiel:prix`. */
  montant?: number | null;
  ecart?: number | null;
}

export interface ListeFournisseurs {
  data: Fournisseur[];
  categories: { id: number; nom: string }[];
}

export type FournisseurStatut = 'actifs' | 'inactifs' | 'tous';

export interface FournisseurFiltres {
  q: string;
  categorie: number | '';
  statut: FournisseurStatut;
}

export interface FournisseurSaisie {
  nom: string;
  contact: string;
  telephone: string;
  actif: boolean;
  categorieIds: number[];
}

@Injectable({ providedIn: 'root' })
export class FournisseursService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/achats/fournisseurs`;

  liste(filtres: FournisseurFiltres): Observable<ListeFournisseurs> {
    return this.http.get<ListeFournisseurs>(this.base, { params: this.params(filtres) });
  }

  fiche(id: number): Observable<FicheFournisseur> {
    return this.http.get<FicheFournisseur>(`${this.base}/${id}`);
  }

  /** The categories of the directory, for the form opened from a supplier's page. */
  categories(): Observable<{ id: number; nom: string }[]> {
    return this.liste({ q: '', categorie: '', statut: 'tous' }).pipe(map((l) => l.categories));
  }

  export(filtres: FournisseurFiltres): Observable<Blob> {
    return this.http.get(`${this.base}/export`, { params: this.params(filtres), responseType: 'blob' });
  }

  /** The active names, to propose where a supplier is typed. Silent: the field stays free text without them. */
  noms(): Observable<string[]> {
    return this.http
      .get<{ data: string[] }>(`${this.base}/noms`, { headers: new HttpHeaders({ [SKIP_ERROR_HANDLING]: '1' }) })
      .pipe(map((r) => r.data));
  }

  enregistrer(id: number | null, saisie: FournisseurSaisie): Observable<{ id: number }> {
    return id === null ? this.http.post<{ id: number }>(this.base, saisie) : this.http.patch<{ id: number }>(`${this.base}/${id}`, saisie);
  }

  private params(filtres: FournisseurFiltres): HttpParams {
    let params = new HttpParams().set('statut', filtres.statut);
    if (filtres.q.trim()) params = params.set('q', filtres.q.trim());
    if (filtres.categorie !== '') params = params.set('categorie', filtres.categorie);
    return params;
  }
}

export interface LivraisonCommande {
  etat: 'livree' | 'partielle' | 'attendue' | 'non_livree';
  jours: number | null;
  attendueLe: string | null;
}

export interface Justificatif {
  id: number;
  type: 'bon_commande' | 'facture';
  typeLabel: string;
  numero: string | null;
  date: string;
  fichierId: number;
  nom: string | null;
}

/** Prices, documents and the order form number are absent without `materiel:prix`. */
export interface CommandeFournisseur {
  demandeId: number;
  numero: string;
  date: string;
  lignes: { libelle: string; quantite: number; prixReel?: number | null; prixEstime?: number | null; ecart?: number | null }[];
  livraison: LivraisonCommande;
  bonCommande?: string | null;
  total?: number | null;
  justificatifs?: Justificatif[];
}

export interface FicheFournisseur {
  fournisseur: Fournisseur;
  commandes: CommandeFournisseur[];
  articles: { libelle: string; quantite: number; date: string; prix?: number | null; ecart?: number | null }[];
  justificatifs?: Justificatif[];
  infos: {
    depuis: string | null;
    premiereCommande: { demandeId: number; numero: string; date: string } | null;
    lignesEstimees: number;
    lignesRetenues: number;
    parMois: { mois: string; valeur: number }[];
  };
}
