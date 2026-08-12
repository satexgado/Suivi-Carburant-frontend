import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant, DemandeCarburantFilter, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { EmptyStateComponent } from '../../../shared';

@Component({
  selector: 'app-historique',
  imports: [DatePipe, DsCardComponent, DsBadgeComponent, DsPaginationComponent, EmptyStateComponent],
  templateUrl: './historique.component.html',
  styleUrl: './historique.component.scss',
})
export class HistoriqueComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly router = inject(Router);
  protected readonly StatutDemande = StatutDemande;

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly statutFilter = signal<StatutDemande | ''>('');

  private filter: DemandeCarburantFilter = { page: 1, per_page: 20 };

  ngOnInit(): void {
    this.load();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.filter = { ...this.filter, search: value, page: 1 };
    this.load();
  }

  protected onStatutChange(value: string): void {
    this.statutFilter.set(value as StatutDemande | '');
    this.filter = { ...this.filter, statut: (value as StatutDemande) || undefined, page: 1 };
    this.load();
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected openDemande(demande: DemandeCarburant): void {
    this.router.navigate(['/demandes', demande.id]);
  }

  protected statutVariant(statut: StatutDemande): DsBadgeVariant {
    switch (statut) {
      case StatutDemande.Valide:
        return 'success';
      case StatutDemande.Rejete:
        return 'danger';
      default:
        return 'neutral';
    }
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

  private load(): void {
    this.loading.set(true);
    this.demandeService.list(this.filter).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
