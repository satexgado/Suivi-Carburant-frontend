import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Titulaire, TitulaireFilter } from '../../../core/models/titulaire/titulaire.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { SearchableSelectSuggestions } from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

/** Also feeds the vehicle-form's "Titulaire" ds-searchable-select, alongside its own "Titulaires" list/detail screens. */
@Injectable({ providedIn: 'root' })
export class TitulaireService extends BaseApiService {
  protected readonly resourcePath = 'titulaires';

  list(filter?: TitulaireFilter): Observable<PaginatedResponse<Titulaire>> {
    return this.getList<Titulaire>(filter);
  }

  suggestions(): Observable<SearchableSelectSuggestions> {
    return this.http.get<SearchableSelectSuggestions>(`${this.resourceUrl()}/suggestions`);
  }

  get(id: number): Observable<Titulaire> {
    return this.getOne<Titulaire>(id);
  }

  /** Edit-only — a titulaire is never created standalone (see vehicle-form/import), and only third-party titulaires accept this (see TitulaireController::update()). */
  updateOne(id: number, payload: Partial<Titulaire>, expectedUpdatedAt?: string): Observable<Titulaire> {
    return this.update<Titulaire>(id, payload, { ifUnmodifiedSince: expectedUpdatedAt });
  }

  /** "Devenir client" — links this third-party titulaire to a newly-created client (see TitulaireController::linkClient()). */
  linkClient(id: number, clientId: number): Observable<Titulaire> {
    return this.http.post<Titulaire>(`${this.resourceUrl()}/${id}/link-client`, { clientId });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
