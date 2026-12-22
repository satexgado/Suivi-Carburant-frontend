import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Equipe, EquipeInput, EquipePersonne, EquipesVue } from '../../../core/models/admin/equipe.model';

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

  /** The screen's data: teams with counts, and every person with the teams they are in. */
  vue(): Observable<EquipesVue> {
    return this.http.get<EquipesVue>(`${this.resourceUrl()}/vue`);
  }

  /** The teams a person belongs to as a member, set in one go. */
  equipesDe(userId: number, equipeIds: number[]): Observable<{ ok: boolean }> {
    return this.http.put<{ ok: boolean }>(`${this.resourceUrl()}/personnes/${userId}`, { equipeIds });
  }

  /** Add several people to a team, or remove them from it. */
  membresLot(userIds: number[], equipeId: number, action: 'ajouter' | 'retirer'): Observable<{ ok: boolean; ignores: number }> {
    return this.http.post<{ ok: boolean; ignores: number }>(`${this.resourceUrl()}/membres-lot`, { userIds, equipeId, action });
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
