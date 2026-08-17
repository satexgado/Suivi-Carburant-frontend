import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminRegion } from '../../../../core/models/admin/reference-data-admin.model';

/** Not paginated — regions/sites/motifs are always small, full lists (see RegionController). */
@Injectable({ providedIn: 'root' })
export class RegionService extends BaseApiService {
  protected readonly resourcePath = 'regions';

  list(): Observable<AdminRegion[]> {
    return this.http.get<{ data: AdminRegion[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  createOne(nom: string): Observable<AdminRegion> {
    return this.create<AdminRegion>({ nom });
  }

  updateOne(id: number, nom: string): Observable<AdminRegion> {
    return this.update<AdminRegion>(id, { nom });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
