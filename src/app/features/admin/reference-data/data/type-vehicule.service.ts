import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminTypeVehicule } from '../../../../core/models/admin/reference-data-admin.model';
import { PaginationParams, PaginatedResponse } from '../../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class TypeVehiculeService extends BaseApiService {
  protected readonly resourcePath = 'vehicle-types';

  list(): Observable<AdminTypeVehicule[]> {
    return this.http.get<{ data: AdminTypeVehicule[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  /** Called with an explicit `search`/`page`/`per_page` — the Vehicle form's Type Mode 3
   * search/loadPage adapters. Backend takes the paginated branch whenever either param is
   * present (see TypeVehiculeController::index()); list() above (no params) stays untouched. */
  listPaginated(filter?: PaginationParams): Observable<PaginatedResponse<AdminTypeVehicule>> {
    return this.getList<AdminTypeVehicule>(filter);
  }

  /** ds-searchable-select suggestions for the Vehicle form's Type field. */
  suggestions(): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`);
  }

  createOne(nom: string): Observable<AdminTypeVehicule> {
    return this.create<AdminTypeVehicule>({ nom });
  }

  updateOne(id: number, nom: string): Observable<AdminTypeVehicule> {
    return this.update<AdminTypeVehicule>(id, { nom });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
