import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Marque, MarqueFilter } from '../../../core/models/vehicle-reference/marque.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class MarqueService extends BaseApiService {
  protected readonly resourcePath = 'marques';

  list(filter?: MarqueFilter): Observable<PaginatedResponse<Marque>> {
    return this.getList<Marque>(filter);
  }

  get(id: number): Observable<Marque> {
    return this.getOne<Marque>(id);
  }

  createOne(payload: Partial<Marque>): Observable<Marque> {
    return this.create<Marque>(payload);
  }

  updateOne(id: number, payload: Partial<Marque>): Observable<Marque> {
    return this.update<Marque>(id, payload);
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }

  /** ds-searchable-select suggestions (Récents/Fréquents/Récents dans l'équipe) — see MarqueController::suggestions(). */
  suggestions(): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`);
  }
}
