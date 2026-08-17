import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminDomaineActivite } from '../../../../core/models/admin/reference-data-admin.model';

/** Not paginated — like regions/sites/motifs, domaines d'activité are always a small, full list. */
@Injectable({ providedIn: 'root' })
export class DomaineActiviteService extends BaseApiService {
  protected readonly resourcePath = 'domaines-activite';

  list(): Observable<AdminDomaineActivite[]> {
    return this.http.get<{ data: AdminDomaineActivite[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  createOne(nom: string): Observable<AdminDomaineActivite> {
    return this.create<AdminDomaineActivite>({ nom });
  }

  updateOne(id: number, nom: string): Observable<AdminDomaineActivite> {
    return this.update<AdminDomaineActivite>(id, { nom });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
