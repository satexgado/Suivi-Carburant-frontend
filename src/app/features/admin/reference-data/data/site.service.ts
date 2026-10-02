import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminSite } from '../../../../core/models/admin/reference-data-admin.model';
import { PaginationParams, PaginatedResponse } from '../../../../core/models/common/pagination.model';
import { SearchableSelectOption, SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

export type SiteOption = SearchableSelectOption & { regionId: number };
export type SiteSuggestions = SearchableSelectSuggestions & { recents: SiteOption[]; frequents: SiteOption[]; teamRecents?: SiteOption[] };

@Injectable({ providedIn: 'root' })
export class SiteService extends BaseApiService {
  protected readonly resourcePath = 'sites';

  list(): Observable<AdminSite[]> {
    return this.http.get<{ data: AdminSite[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  /** Called with an explicit `search`/`page`/`per_page` — the Saisie form's Site Mode 3
   * search/loadPage adapters (backend takes the paginated branch whenever either param is
   * present, see SiteController::index()); list() above (no params) stays untouched. */
  listPaginated(filter?: PaginationParams): Observable<PaginatedResponse<AdminSite>> {
    return this.getList<AdminSite>(filter);
  }

  /** ds-searchable-select suggestions for the Saisie form's Site field (options also carry `regionId`). */
  suggestions(): Observable<SiteSuggestions> {
    return this.http.get<SiteSuggestions>(`${this.resourceUrl()}/suggestions`);
  }

  createOne(nom: string, regionId: number): Observable<AdminSite> {
    return this.create<AdminSite>({ nom, regionId });
  }

  updateOne(id: number, nom: string, regionId: number): Observable<AdminSite> {
    return this.update<AdminSite>(id, { nom, regionId });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
