import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { EmptyStateComponent, FcfaPipe } from '../../../shared';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

/**
 * "Demandes à régulariser" (plan Lot 5 §1) — every demande missing a linked vehicle and/or
 * chauffeur, with the "Créer"/"Lier" actions already built on detail.component.ts rendered
 * directly in the list instead of only reachable after opening each demande individually.
 * "Créer" jumps straight to the vehicle/chauffeur form (same returnToDemande auto-link flow
 * as detail.component.ts); "Lier un existant" opens the demande's own detail page, which
 * already has that picker built — not duplicated here to avoid maintaining two copies of the
 * ds-searchable-select + confirm flow.
 */
@Component({
  selector: 'app-regularisation',
  imports: [PluralPipe, DatePipe, DsCardComponent, DsPaginationComponent, EmptyStateComponent, FcfaPipe],
  templateUrl: './regularisation.component.html',
  styleUrl: './regularisation.component.scss',
})
export class RegularisationComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly router = inject(Router);
  protected readonly authService = inject(AuthService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly Permission = Permission;

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);

  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  private page = 1;

  ngOnInit(): void {
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected openDemande(demande: DemandeCarburant): void {
    this.router.navigate(['/demandes', demande.id], { state: { from: 'historique' } });
  }

  /** Same navigation target/state as detail.component.ts::createVehicle() — auto-links back to this demande on success. */
  protected createVehicle(demande: DemandeCarburant, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/vehicles/new'], {
      queryParams: { immatriculation: demande.matricule },
      state: { returnToDemande: demande.id },
    });
  }

  protected createChauffeur(demande: DemandeCarburant, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/chauffeurs/new'], {
      queryParams: { nom: demande.chauffeur },
      state: { returnToDemande: demande.id },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.demandeService.list({ non_lie: true, page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
