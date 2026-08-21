import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { FichierService } from '../../fichiers/data/fichier.service';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';

@Component({
  selector: 'app-demande-detail',
  imports: [RouterLink, DatePipe, DsCardComponent, DsBadgeComponent],
  templateUrl: './detail.component.html',
  styleUrl: './detail.component.scss',
})
export class DetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly fichierService = inject(FichierService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly badges = inject(RavitaillementBadgeService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;
  protected readonly StatutDemande = StatutDemande;

  /**
   * "Retour" — sensible to the list screen the user actually came from (passed as
   * router navigation state by each of the 3 entry points), rather than a link
   * hardcoded to /historique regardless of origin. Falls back to Historique when
   * arriving directly (bookmark, page reload — no navigation state available).
   */
  private static readonly BACK_TARGETS: Record<string, { path: string; label: string }> = {
    validation: { path: '/validation', label: 'Validation' },
    anomalies: { path: '/anomalies', label: 'Anomalies' },
    historique: { path: '/historique', label: 'Historique' },
  };
  protected readonly backTo = signal(DetailComponent.BACK_TARGETS['historique']);

  protected readonly demande = signal<DemandeCarburant | null>(null);
  protected readonly loading = signal(true);
  protected readonly processing = signal(false);
  protected readonly photoCompteurUrl = signal<string | null>(null);
  protected readonly photoFactureUrl = signal<string | null>(null);
  protected readonly photoCompteurLoading = signal(false);
  protected readonly photoFactureLoading = signal(false);
  /** Keyed by documentTypeId — dynamic document attachments (see plan addendum 9, part B). */
  protected readonly dynamicDocumentUrls = signal<Map<number, string>>(new Map());

  // Inline edit of the frozen prix_litre_snapshot (see plan §Suite module carburant,
  // phase D, requirement 4) — responsable/admin only, while the demande is en_attente.
  protected readonly editingPrixLitre = signal(false);
  protected readonly editPrixLitreValue = signal<number | null>(null);
  protected readonly savingPrixLitre = signal(false);

  ngOnInit(): void {
    const state = history.state as { from?: string; vehicleId?: number; chauffeurId?: number } | undefined;
    if (state?.from === 'vehicule' && state.vehicleId) {
      this.backTo.set({ path: `/vehicles/${state.vehicleId}`, label: 'Véhicule' });
    } else if (state?.from === 'chauffeur' && state.chauffeurId) {
      this.backTo.set({ path: `/chauffeurs/${state.chauffeurId}`, label: 'Chauffeur' });
    } else if (state?.from && state.from in DetailComponent.BACK_TARGETS) {
      this.backTo.set(DetailComponent.BACK_TARGETS[state.from]);
    }
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.load(id);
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

  /** Same navigation target/permission gate as the removed Historique row action — see plan §H point 5. */
  protected createVehicle(demande: DemandeCarburant): void {
    this.router.navigate(['/vehicles/new'], { queryParams: { immatriculation: demande.matricule } });
  }

  protected createChauffeur(demande: DemandeCarburant): void {
    this.router.navigate(['/chauffeurs/new'], { queryParams: { nom: demande.chauffeur } });
  }

  protected canEditPrixLitre(demande: DemandeCarburant): boolean {
    return (
      demande.statut === StatutDemande.EnAttente &&
      (this.authService.hasPermission(Permission.RavitaillementValidate) || this.authService.isFullAccess)
    );
  }

  protected startEditPrixLitre(demande: DemandeCarburant): void {
    this.editPrixLitreValue.set(demande.prixLitre);
    this.editingPrixLitre.set(true);
  }

  protected cancelEditPrixLitre(): void {
    this.editingPrixLitre.set(false);
  }

  protected confirmEditPrixLitre(): void {
    const demande = this.demande();
    const value = this.editPrixLitreValue();
    if (!demande || value === null || value <= 0) return;
    this.savingPrixLitre.set(true);
    this.demandeService.updatePrixLitre(demande.id, value).subscribe({
      next: (updated) => {
        this.demande.set(updated);
        this.editingPrixLitre.set(false);
        this.savingPrixLitre.set(false);
        this.notifications.success('Prix du litre modifié.');
      },
      error: () => this.savingPrixLitre.set(false),
    });
  }

  protected approve(): void {
    const demande = this.demande();
    if (!demande) return;
    this.confirmDialog
      .confirm({ title: 'Valider la demande', message: `Valider la demande de « ${demande.matricule} » ? Cette décision est définitive.`, confirmLabel: 'Valider' })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.processing.set(true);
        this.demandeService.validateDemande(demande.id).subscribe({
          next: (updated) => {
            this.demande.set(updated);
            this.processing.set(false);
            this.notifications.success('Demande validée.');
            this.badges.refreshPending();
          },
          error: () => this.processing.set(false),
        });
      });
  }

  protected reject(): void {
    const demande = this.demande();
    if (!demande) return;
    this.confirmDialog
      .confirm({ title: 'Rejeter la demande', message: `Rejeter la demande de « ${demande.matricule} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.processing.set(true);
        this.demandeService.reject(demande.id).subscribe({
          next: (updated) => {
            this.demande.set(updated);
            this.processing.set(false);
            this.notifications.success('Demande rejetée.');
            this.badges.refreshPending();
          },
          error: () => this.processing.set(false),
        });
      });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.demandeService.get(id).subscribe({
      next: (demande) => {
        this.demande.set(demande);
        this.loading.set(false);
        if (demande.photoCompteurFichierId) {
          this.photoCompteurLoading.set(true);
          this.fichierService.fetchBlob(demande.photoCompteurFichierId).subscribe((blob) => {
            this.photoCompteurUrl.set(URL.createObjectURL(blob));
            this.photoCompteurLoading.set(false);
          });
        }
        if (demande.photoFactureFichierId) {
          this.photoFactureLoading.set(true);
          this.fichierService.fetchBlob(demande.photoFactureFichierId).subscribe((blob) => {
            this.photoFactureUrl.set(URL.createObjectURL(blob));
            this.photoFactureLoading.set(false);
          });
        }
        for (const document of demande.documents ?? []) {
          this.fichierService.fetchBlob(document.fichierId).subscribe((blob) => {
            this.dynamicDocumentUrls.update((urls) => new Map(urls).set(document.documentTypeId, URL.createObjectURL(blob)));
          });
        }
      },
      error: () => this.loading.set(false),
    });
  }
}
