import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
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
import { DossierUnlinkedComponent } from '../dossier/dossier-unlinked/dossier-unlinked.component';

type DetailState = 'loading' | 'error';

/**
 * "Demandes à régulariser" (plan Lot 5 §1) — every demande missing a linked vehicle and/or chauffeur.
 * A row opens (click / Enter / Space) on the same "Véhicule non lié" / "Chauffeur non lié" cards as the
 * demande's dossier (DossierUnlinkedComponent: fiches proches in one click, search to pick another record,
 * "Créer" with the returnToDemande auto-link) — the linking logic lives there once, not copied here. The
 * "fiches proches" only come with GET /demandes-carburant/{id} (never with the list), so they are fetched
 * when a row is opened, once per demande. The demande's own page stays one click away ("Ouvrir").
 */
@Component({
  selector: 'app-regularisation',
  imports: [PluralPipe, DatePipe, RouterLink, DsCardComponent, DsPaginationComponent, EmptyStateComponent, FcfaPipe, DossierUnlinkedComponent],
  templateUrl: './regularisation.component.html',
  styleUrl: './regularisation.component.scss',
})
export class RegularisationComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  protected readonly authService = inject(AuthService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly Permission = Permission;

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);

  /** The row whose cards are open (one at a time — the first one when a page loads). */
  protected readonly expandedId = signal<number | null>(null);
  /** show() payload per demande (carries `suggestions`), fetched on first opening. */
  protected readonly details = signal<Record<number, DemandeCarburant>>({});
  protected readonly detailStates = signal<Record<number, DetailState>>({});

  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  private page = 1;

  ngOnInit(): void {
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  /** Same gates as the cards themselves (DossierUnlinkedComponent.visible): nothing to open without one of them. */
  protected canRegularise(demande: DemandeCarburant): boolean {
    return (
      (!demande.vehicleId && this.authService.hasPermission(Permission.VehiclesWrite)) ||
      (!demande.chauffeurId && this.authService.hasPermission(Permission.ChauffeursManage))
    );
  }

  protected toggle(demande: DemandeCarburant): void {
    if (!this.canRegularise(demande)) return;
    if (this.expandedId() === demande.id) {
      this.expandedId.set(null);
      return;
    }
    this.expandedId.set(demande.id);
    this.ensureDetail(demande);
  }

  protected retryDetail(demande: DemandeCarburant): void {
    this.fetchDetail(demande.id);
  }

  /** A card linked its record: re-read the demande — fully linked leaves the list, half linked keeps the other card. */
  protected onLinked(demande: DemandeCarburant): void {
    this.demandeService.get(demande.id).subscribe({
      next: (updated) => {
        if (updated.vehicleId && updated.chauffeurId) {
          this.expandedId.set(null);
          this.load();
          return;
        }
        this.details.update((d) => ({ ...d, [updated.id]: updated }));
        this.rows.update((rows) => rows.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
      },
      error: () => this.load(),
    });
  }

  private ensureDetail(demande: DemandeCarburant): void {
    if (this.details()[demande.id] || this.detailStates()[demande.id] === 'loading') return;
    this.fetchDetail(demande.id);
  }

  private fetchDetail(id: number): void {
    this.detailStates.update((s) => ({ ...s, [id]: 'loading' }));
    this.demandeService.get(id).subscribe({
      next: (detail) => {
        this.details.update((d) => ({ ...d, [id]: detail }));
        this.detailStates.update((s) => {
          const { [id]: _done, ...rest } = s;
          return rest;
        });
      },
      error: () => this.detailStates.update((s) => ({ ...s, [id]: 'error' })),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.demandeService.list({ non_lie: true, page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.details.set({});
        this.detailStates.set({});
        this.loading.set(false);
        // Last page emptied by the links just made: step back instead of showing "Rien à régulariser" over earlier pages.
        if (response.data.length === 0 && this.page > 1) {
          this.page -= 1;
          this.load();
          return;
        }
        const first = response.data[0];
        this.expandedId.set(first && this.canRegularise(first) ? first.id : null);
        if (first && this.canRegularise(first)) this.ensureDetail(first);
      },
      error: () => this.loading.set(false),
    });
  }
}
