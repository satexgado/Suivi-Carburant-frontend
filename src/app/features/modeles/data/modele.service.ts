import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Modele, ModeleFilter } from '../../../core/models/vehicle-reference/modele.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Injectable({ providedIn: 'root' })
export class ModeleService extends BaseApiService {
  protected readonly resourcePath = 'modeles';

  list(filter?: ModeleFilter): Observable<PaginatedResponse<Modele>> {
    return this.getList<Modele>(filter);
  }

  get(id: number): Observable<Modele> {
    return this.getOne<Modele>(id);
  }

  createOne(payload: Partial<Modele>): Observable<Modele> {
    return this.create<Modele>(payload);
  }

  updateOne(id: number, payload: Partial<Modele>): Observable<Modele> {
    return this.update<Modele>(id, payload);
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }

  /** ds-searchable-select suggestions — optionally scoped to a marque (co-occurrence bias, see ModeleController::suggestions()). */
  suggestions(marque?: string | null): Observable<SearchableSelectSuggestions> {
    const params = marque ? { marque } : undefined;
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`, { params });
  }
}
