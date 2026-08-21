import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminProjet } from '../../../../core/models/admin/reference-data-admin.model';

/** Not paginated — like regions/sites/motifs, projets are always a small, full list. */
@Injectable({ providedIn: 'root' })
export class ProjetService extends BaseApiService {
  protected readonly resourcePath = 'projets';

  list(): Observable<AdminProjet[]> {
    return this.http.get<{ data: AdminProjet[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  createOne(nom: string): Observable<AdminProjet> {
    return this.create<AdminProjet>({ nom });
  }

  updateOne(id: number, nom: string): Observable<AdminProjet> {
    return this.update<AdminProjet>(id, { nom });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
