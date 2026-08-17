import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminMotif } from '../../../../core/models/admin/reference-data-admin.model';
import { PaginationParams, PaginatedResponse } from '../../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class MotifService extends BaseApiService {
  protected readonly resourcePath = 'motifs';

  list(): Observable<AdminMotif[]> {
    return this.http.get<{ data: AdminMotif[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  /** Called with an explicit `search`/`page`/`per_page` — the Saisie form's Motif Mode 3
   * search/loadPage adapters. Backend takes the paginated branch whenever either param is
   * present (see MotifController::index()); list() above (no params) stays untouched. */
  listPaginated(filter?: PaginationParams): Observable<PaginatedResponse<AdminMotif>> {
    return this.getList<AdminMotif>(filter);
  }

  /** ds-searchable-select suggestions for the Saisie form's Motif field. */
  suggestions(): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`);
  }

  createOne(nom: string): Observable<AdminMotif> {
    return this.create<AdminMotif>({ nom });
  }

  updateOne(id: number, nom: string): Observable<AdminMotif> {
    return this.update<AdminMotif>(id, { nom });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
