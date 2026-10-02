import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { AnomalieService } from './anomalie.service';
import { DemandeCarburantService, DemandeIdsContext } from './demande-carburant.service';
import { DemandeNavState } from '../../../core/models/ravitaillement/demande-nav-state.model';

export type { DemandeNavState };

/**
 * Resolves the list a demande was opened from into its ordered ids ("4 sur 23", ↑/↓, "Valider et suivante").
 * Only the lists that have an "ids" endpoint qualify; any other origin (dashboard, notification, direct link…)
 * resolves to null and the page simply has no counter. A failure is silent: navigation is a convenience.
 */
@Injectable({ providedIn: 'root' })
export class DemandeNavigationService {
  private readonly demandes = inject(DemandeCarburantService);
  private readonly anomalies = inject(AnomalieService);

  resolve(state: DemandeNavState | undefined): Observable<DemandeIdsContext | null> {
    if (!state?.query) return of(null);

    const source =
      state.from === 'historique'
        ? this.demandes.ids(state.query)
        : state.from === 'anomalies'
          ? this.anomalies.ids(state.query)
          : state.from === 'validation'
            ? this.demandes.pendingIds(state.query)
            : null;

    return source ? source.pipe(catchError(() => of(null))) : of(null);
  }
}
