import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminMotif } from '../../../../core/models/admin/reference-data-admin.model';

@Injectable({ providedIn: 'root' })
export class MotifService extends BaseApiService {
  protected readonly resourcePath = 'motifs';

  list(): Observable<AdminMotif[]> {
    return this.http.get<{ data: AdminMotif[] }>(this.resourceUrl()).pipe(map((r) => r.data));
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
