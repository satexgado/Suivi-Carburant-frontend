import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { DemandeCarburant } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { Anomalie } from '../../../../core/models/ravitaillement/anomalie.model';
import { FcfaPipe } from '../../../../shared';
import { DsBadgeComponent, DsBadgeVariant } from '../../../../design-system/ui/ds-badge/ds-badge.component';

/**
 * One compact row in the Validation queue (left pane of the split view — see
 * plan Vague 1, V1/V3). Presentational only: all state (selection, active row,
 * multi-select eligibility) is owned by ValidationComponent.
 */
@Component({
  selector: 'app-validation-queue-item',
  imports: [DatePipe, FcfaPipe, DsBadgeComponent],
  templateUrl: './validation-queue-item.component.html',
  styleUrl: './validation-queue-item.component.scss',
})
export class ValidationQueueItemComponent {
  readonly demande = input.required<DemandeCarburant>();
  readonly selected = input(false);
  readonly active = input(false);
  /** Multi-select checkbox only ever selectable for anomaly-free demandes (plan V3 — server-side rule mirrored client-side). */
  readonly selectable = input(true);

  readonly select = output<void>();
  readonly toggleSelect = output<void>();

  // V7 — the queue used to signal an anomaly with a bare colored dot (title-only,
  // invisible without hover/screen reader). The label now names the type too, not
  // just the severity, so it's readable at a glance.
  protected readonly topAnomaly = computed<Anomalie | null>(() => {
    const anomalies = this.demande().anomalies ?? [];
    return anomalies.find((a) => a.severite === 'haute') ?? anomalies[0] ?? null;
  });

  protected readonly extraAnomaliesCount = computed(() => Math.max(0, (this.demande().anomalies?.length ?? 0) - 1));

  /** "depuis 3 j" — whole days since the entry; nothing for a demande entered today. */
  protected readonly waitingDays = computed(() => {
    const days = Math.floor((Date.now() - Date.parse(this.demande().createdAt)) / 86_400_000);
    return Number.isFinite(days) && days > 0 ? days : 0;
  });

  /** A chauffeur/véhicule record is still missing — flagged so it can be fixed from the dossier. */
  protected readonly unlinked = computed(() => !this.demande().vehicleId || !this.demande().chauffeurId);

  protected severityVariant(severite: 'haute' | 'moyenne'): DsBadgeVariant {
    return severite === 'haute' ? 'danger' : 'warning';
  }

  protected onToggleSelect(event: Event): void {
    event.stopPropagation();
    this.toggleSelect.emit();
  }
}
