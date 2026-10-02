import { Component, computed, input } from '@angular/core';
import { Anomalie } from '../../../../core/models/ravitaillement/anomalie.model';
import { DsBadgeComponent, DsBadgeVariant } from '../../../../design-system/ui/ds-badge/ds-badge.component';

/**
 * "N anomalies" card of a demande's dossier (detail page and Validation): one row per anomaly, most severe first,
 * a coloured stripe by severity and the precise sentence behind the flag (`detail`, else the generic description).
 */
@Component({
  selector: 'app-dossier-anomalies',
  imports: [DsBadgeComponent],
  templateUrl: './dossier-anomalies.component.html',
  styleUrl: './dossier-anomalies.component.scss',
})
export class DossierAnomaliesComponent {
  readonly anomalies = input<Anomalie[]>([]);

  protected readonly sorted = computed<Anomalie[]>(() =>
    [...this.anomalies()].sort((a, b) => (a.severite === 'haute' ? 0 : 1) - (b.severite === 'haute' ? 0 : 1)),
  );

  protected variant(severite: 'haute' | 'moyenne'): DsBadgeVariant {
    return severite === 'haute' ? 'danger' : 'warning';
  }
}