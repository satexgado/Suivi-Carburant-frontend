import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DemandeCarburant } from '../../../../../core/models/ravitaillement/demande-carburant.model';
import { DemandeNavState } from '../../../../../core/models/ravitaillement/demande-nav-state.model';
import { Anomalie, AnomalyType } from '../../../../../core/models/ravitaillement/anomalie.model';
import { InsightItem, ValidationInsight } from '../../../../../core/models/ravitaillement/validation-insight.model';
import { FcfaPipe } from '../../../../../shared';
import { PreviewDrawerComponent } from '../../../../../shared/ui/preview-drawer/preview-drawer.component';
import { DemandeCarburantService } from '../../../data/demande-carburant.service';
import { DossierActionBarComponent } from '../../../dossier/dossier-action-bar/dossier-action-bar.component';
import { DossierDocumentsComponent } from '../../../dossier/dossier-documents/dossier-documents.component';
import { ValidationInsightComponent } from '../../insight/validation-insight/validation-insight.component';
import { severityRank } from '../validation-order.util';

const SHORT_LABELS: Record<AnomalyType, string> = {
  [AnomalyType.KmRegression]: 'Km en régression',
  [AnomalyType.MissingInvoice]: 'Facture manquante',
  [AnomalyType.MissingOdometerPhoto]: 'Photo compteur manquante',
  [AnomalyType.AmountOverCeiling]: 'Plafond dépassé',
  [AnomalyType.HighConsumption]: 'Conso. anormale',
  [AnomalyType.ConcurrentZones]: 'Deux zones le même jour',
};

/**
 * « Analyse » layout of the Validation screen: the queue grouped by gravity on the left, and on the right the
 * chart + interpretation that matches the selected demande's anomaly (consumption, distance between pleins, amounts,
 * the day's zones, justificatifs, expected mileage). The numbers come from GET /demandes-carburant/{id}/insight,
 * fetched on selection (the anomaly's own sentence stands in while it loads or if it fails). Presentational for
 * decisions: they are emitted to ValidationComponent.
 */
@Component({
  selector: 'app-validation-analysis-view',
  imports: [
    DatePipe,
    RouterLink,
    FcfaPipe,
    PreviewDrawerComponent,
    DossierActionBarComponent,
    DossierDocumentsComponent,
    ValidationInsightComponent,
  ],
  templateUrl: './validation-analysis-view.component.html',
  styleUrl: './validation-analysis-view.component.scss',
})
export class ValidationAnalysisViewComponent {
  private readonly demandeService = inject(DemandeCarburantService);

  /** The whole queue, already ordered by gravity. */
  readonly rows = input.required<DemandeCarburant[]>();
  readonly selectedId = input<number | null>(null);
  readonly readyCount = input(0);
  readonly processingId = input<number | null>(null);
  readonly photoCompteurUrl = input<string | null>(null);
  readonly photoFactureUrl = input<string | null>(null);
  readonly photoCompteurLoading = input(false);
  readonly photoFactureLoading = input(false);
  readonly dynamicDocumentUrls = input<Map<number, string>>(new Map());
  readonly fullState = input<DemandeNavState>({ from: 'validation', label: 'Validation' });

  readonly select = output<DemandeCarburant>();
  readonly approve = output<{ row: DemandeCarburant; motif?: string }>();
  readonly reject = output<DemandeCarburant>();
  readonly validateReady = output<void>();
  /** Narrow screens show one pane at a time: « Retour à la liste » leaves the analysis (the host clears the selection). */
  readonly back = output<void>();
  readonly enlarge = output<{ url: string; alt: string }>();

  protected readonly AnomalyType = AnomalyType;
  protected readonly motif = signal('');
  protected readonly photosOpen = signal(false);

  protected readonly insight = signal<ValidationInsight | null>(null);
  protected readonly insightLoading = signal(false);
  protected readonly activeType = signal<AnomalyType | null>(null);

  protected readonly selected = computed(() => this.rows().find((r) => r.id === this.selectedId()) ?? null);

  protected readonly groups = computed(() => {
    const rows = this.rows();
    return [
      { key: 'haute', title: 'Haute', rows: rows.filter((r) => severityRank(r) === 0) },
      { key: 'moyenne', title: 'Moyenne', rows: rows.filter((r) => severityRank(r) === 1) },
      { key: 'sans', title: 'Sans anomalie', rows: rows.filter((r) => severityRank(r) === 2) },
    ].filter((g) => g.rows.length > 0);
  });

  /** The anomalies of the selected demande, most severe first (tabs when there are several). */
  protected readonly anomalies = computed<Anomalie[]>(() =>
    [...(this.selected()?.anomalies ?? [])].sort((a, b) => (a.severite === 'haute' ? 0 : 1) - (b.severite === 'haute' ? 0 : 1)),
  );

  protected readonly activeAnomaly = computed<Anomalie | null>(() => this.anomalies().find((a) => a.type === this.activeType()) ?? this.anomalies()[0] ?? null);

  protected readonly activeItem = computed<InsightItem | null>(() => {
    const type = this.activeAnomaly()?.type;
    return this.insight()?.items.find((i) => i.type === type) ?? null;
  });

  protected readonly hasHaute = computed(() => this.anomalies().some((a) => a.severite === 'haute'));
  protected readonly kmAlert = computed(() => this.anomalies().some((a) => a.type === AnomalyType.KmRegression));
  protected readonly photoCount = computed(() => {
    const row = this.selected();
    return row ? (row.photoCompteurFichierId ? 1 : 0) + (row.photoFactureFichierId ? 1 : 0) + (row.documents?.length ?? 0) : 0;
  });

  private loadedFor: number | null = null;

  constructor() {
    // A different demande selected: fetch its analysis (stale answers are dropped), reset the tab and the motif.
    effect(() => {
      const id = this.selectedId();
      untracked(() => {
        this.motif.set('');
        this.activeType.set(null);
        this.photosOpen.set(false);
        if (id === null || id === this.loadedFor) return;
        this.loadedFor = id;
        this.insight.set(null);
        const row = this.selected();
        if (!row || (row.anomalies ?? []).length === 0) {
          this.insightLoading.set(false);
          return;
        }
        this.insightLoading.set(true);
        this.demandeService.insight(id).subscribe({
          next: (insight) => {
            if (this.loadedFor !== id) return;
            this.insight.set(insight);
            this.insightLoading.set(false);
          },
          error: () => {
            if (this.loadedFor === id) this.insightLoading.set(false);
          },
        });
      });
    });
  }

  protected shortLabel(anomalie: Anomalie): string {
    return SHORT_LABELS[anomalie.type] ?? anomalie.label;
  }

  protected topAnomaly(row: DemandeCarburant): Anomalie | null {
    const anomalies = row.anomalies ?? [];
    return anomalies.find((a) => a.severite === 'haute') ?? anomalies[0] ?? null;
  }

  protected shortName(name: string): string {
    const parts = name.trim().split(/\s+/);
    return parts.length < 2 ? name : `${parts[0][0]}. ${parts.slice(1).join(' ')}`;
  }

  protected canApprove(): boolean {
    return !this.hasHaute() || this.motif().trim().length > 0;
  }

  protected onApprove(): void {
    const row = this.selected();
    if (!row || !this.canApprove()) return;
    const motif = this.motif().trim();
    this.approve.emit({ row, motif: motif || undefined });
    this.motif.set('');
  }
}