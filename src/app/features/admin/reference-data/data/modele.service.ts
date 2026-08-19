import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminModele } from '../../../../core/models/admin/reference-data-admin.model';
import { PaginationParams, PaginatedResponse } from '../../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

/** Adds the Marque name filter the Vehicle form's Modèle field scopes itself by (see plan §G). */
interface ModeleFilter extends PaginationParams {
  marque?: string;
}

@Injectable({ providedIn: 'root' })
export class ModeleService extends BaseApiService {
  protected readonly resourcePath = 'modeles';

  /** Admin CRUD screen — unscoped, every modèle across every marque (mirrors Site's list()). */
  list(): Observable<AdminModele[]> {
    return this.http.get<{ data: AdminModele[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  /** The Vehicle form's Modèle Mode 3 search/loadPage adapters — `marque` scopes results to
   * whichever Marque is currently selected on the form. */
  listPaginated(filter?: ModeleFilter): Observable<PaginatedResponse<AdminModele>> {
    return this.getList<AdminModele>(filter);
  }

  /** ds-searchable-select suggestions, scoped to the given Marque name — "Fréquents" reflects
   * the real (marque, modele) combination, not modèle alone (see plan §G). Empty when no
   * marque is selected yet (the field is disabled in that case anyway). */
  suggestions(marque: string): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`, { params: { marque } });
  }

  createOne(nom: string, marqueId: number): Observable<AdminModele> {
    return this.create<AdminModele>({ nom, marqueId });
  }

  updateOne(id: number, nom: string, marqueId: number): Observable<AdminModele> {
    return this.update<AdminModele>(id, { nom, marqueId });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
