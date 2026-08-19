import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminMarque } from '../../../../core/models/admin/reference-data-admin.model';
import { PaginationParams, PaginatedResponse } from '../../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class MarqueService extends BaseApiService {
  protected readonly resourcePath = 'marques';

  list(): Observable<AdminMarque[]> {
    return this.http.get<{ data: AdminMarque[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  /** Called with an explicit `search`/`page`/`per_page` — the Vehicle form's Marque Mode 3
   * search/loadPage adapters. Backend takes the paginated branch whenever either param is
   * present (see MarqueController::index()); list() above (no params) stays untouched. */
  listPaginated(filter?: PaginationParams): Observable<PaginatedResponse<AdminMarque>> {
    return this.getList<AdminMarque>(filter);
  }

  /** ds-searchable-select suggestions for the Vehicle form's Marque field — global frequency
   * (nothing is selected yet to bias Marque by, see plan §G). */
  suggestions(): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`);
  }

  createOne(nom: string): Observable<AdminMarque> {
    return this.create<AdminMarque>({ nom });
  }

  updateOne(id: number, nom: string): Observable<AdminMarque> {
    return this.update<AdminMarque>(id, { nom });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
