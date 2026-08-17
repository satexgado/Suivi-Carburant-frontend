import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { AnomalieService, AnomalyCounts } from '../data/anomalie.service';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { EmptyStateComponent } from '../../../shared';

const ANOMALY_LABELS: Record<AnomalyType, string> = {
  [AnomalyType.KmRegression]: 'Kilométrage en régression',
  [AnomalyType.MissingInvoice]: 'Facture manquante',
  [AnomalyType.MissingOdometerPhoto]: 'Photo du compteur manquante',
  [AnomalyType.AmountOverCeiling]: 'Montant supérieur au plafond',
  [AnomalyType.HighConsumption]: 'Consommation anormale',
  [AnomalyType.ConcurrentZones]: 'Utilisation simultanée dans deux zones',
};

@Component({
  selector: 'app-anomalies',
  imports: [DatePipe, DsCardComponent, DsPaginationComponent, EmptyStateComponent],
  templateUrl: './anomalies.component.html',
  styleUrl: './anomalies.component.scss',
})
export class AnomaliesComponent implements OnInit {
  private readonly anomalieService = inject(AnomalieService);
  private readonly router = inject(Router);

  protected readonly anomalyLabels = ANOMALY_LABELS;
  protected readonly anomalyTypes = Object.values(AnomalyType);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly counts = signal<AnomalyCounts | null>(null);
  protected readonly loading = signal(false);
  protected readonly activeFilter = signal<AnomalyType | 'tous'>('tous');

  private page = 1;

  ngOnInit(): void {
    this.anomalieService.counts().subscribe((counts) => this.counts.set(counts));
    this.load();
  }

  protected setFilter(filter: AnomalyType | 'tous'): void {
    this.activeFilter.set(filter);
    this.page = 1;
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected statutLabel(statut: StatutDemande): string {
    switch (statut) {
      case StatutDemande.Valide:
        return 'Validée';
      case StatutDemande.Rejete:
        return 'Rejetée';
      default:
        return 'En attente';
    }
  }

  protected openDemande(demande: DemandeCarburant): void {
    this.router.navigate(['/demandes', demande.id]);
  }

  private load(): void {
    this.loading.set(true);
    const filter = this.activeFilter();
    this.anomalieService.index({ type: filter === 'tous' ? undefined : filter, page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
