import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Equipe, EquipeInput, EquipePersonne } from '../../../core/models/admin/equipe.model';

@Injectable({ providedIn: 'root' })
export class EquipeService extends BaseApiService {
  protected readonly resourcePath = 'equipes';

  list(): Observable<Equipe[]> {
    return this.http.get<{ data: Equipe[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  /** Active accounts that may lead or join a team. */
  personnes(): Observable<EquipePersonne[]> {
    return this.http.get<{ data: EquipePersonne[] }>(`${this.resourceUrl()}/personnes`).pipe(map((r) => r.data));
  }

  createOne(input: EquipeInput): Observable<Equipe> {
    return this.create<Equipe, EquipeInput>(input);
  }

  updateOne(id: number, input: EquipeInput): Observable<Equipe> {
    return this.update<Equipe, EquipeInput>(id, input);
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}
