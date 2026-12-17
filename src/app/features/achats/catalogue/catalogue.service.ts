import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AchatArticle, AchatArticleInput, AchatArticleOptions, AchatCategorie, NomARattacher } from '../../../core/models/achats/article.model';
import { PaginatedResponse, PaginationMeta } from '../../../core/models/common/pagination.model';

/** The catalogue list also says how many free-typed names wait for a link. */
export type ArticlesPage = PaginatedResponse<AchatArticle> & { meta: PaginationMeta & { aRattacher?: number } };

export interface ArticleFilters {
  search?: string;
  categorie_id?: number | '';
  mode_suivi?: string;
  actif?: '' | '0' | '1';
  page?: number;
  per_page?: number;
}

@Injectable({ providedIn: 'root' })
export class CatalogueService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/achats`;

  articles(filters: ArticleFilters): Observable<ArticlesPage> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') params[key] = String(value);
    }
    return this.http.get<ArticlesPage>(`${this.base}/articles`, { params });
  }

  aRattacher(): Observable<NomARattacher[]> {
    return this.http.get<{ data: NomARattacher[] }>(`${this.base}/articles/a-rattacher`).pipe(map((r) => r.data));
  }

  rattacher(libelle: string, articleId: number): Observable<{ rattachees: number; ignorees: number }> {
    return this.http.post<{ rattachees: number; ignorees: number }>(`${this.base}/articles/rattacher`, { libelle, articleId });
  }

  options(): Observable<AchatArticleOptions> {
    return this.http.get<AchatArticleOptions>(`${this.base}/articles/options`);
  }

  createArticle(body: AchatArticleInput): Observable<AchatArticle> {
    return this.http.post<AchatArticle>(`${this.base}/articles`, body);
  }

  updateArticle(id: number, body: Partial<AchatArticleInput>): Observable<AchatArticle> {
    return this.http.patch<AchatArticle>(`${this.base}/articles/${id}`, body);
  }

  categories(): Observable<AchatCategorie[]> {
    return this.http.get<{ data: AchatCategorie[] }>(`${this.base}/categories`).pipe(map((r) => r.data));
  }

  createCategorie(nom: string): Observable<AchatCategorie> {
    return this.http.post<AchatCategorie>(`${this.base}/categories`, { nom });
  }

  renameCategorie(id: number, nom: string): Observable<AchatCategorie> {
    return this.http.patch<AchatCategorie>(`${this.base}/categories/${id}`, { nom });
  }

  deleteCategorie(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/categories/${id}`);
  }
}
