import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { ChauffeurService } from '../data/chauffeur.service';
import { ActivityLogService } from '../../admin/activity-log/data/activity-log.service';
import { DemandeCarburantService } from '../../ravitaillement/data/demande-carburant.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { VehicleConsumption } from '../../../core/models/vehicle/vehicle.model';
import { ActivityLog } from '../../../core/models/admin/activity-log.model';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { actionLabel, actionVariant } from '../../../core/utils/activity-log.util';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { UserLinkComponent, RefreshToastComponent, FcfaPipe } from '../../../shared';

@Component({
  selector: 'app-chauffeur-detail',
  imports: [RouterLink, DatePipe, DsCardComponent, DsBadgeComponent, UserLinkComponent, RefreshToastComponent, FcfaPipe],
  templateUrl: './chauffeur-detail.component.html',
  styleUrl: './chauffeur-detail.component.scss',
})
export class ChauffeurDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly activityLogService = inject(ActivityLogService);
  private readonly demandeCarburantService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly Permission = Permission;

  /** Concurrent-edit detection — see load()/reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;
  private currentChauffeurId: number | null = null;

  protected readonly chauffeur = signal<Chauffeur | null>(null);
  protected readonly loading = signal(true);
  protected readonly activity = signal<ActivityLog[]>([]);
  protected readonly demandes = signal<DemandeCarburant[]>([]);
  protected readonly consumption = signal<VehicleConsumption | null>(null);
  protected readonly consumptionError = signal(false);

  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentChauffeurId = id;
      this.load(id);
      if (this.authService.isFullAccess) {
        this.loadActivity(id);
      }
      if (this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate])) {
        this.loadDemandes(id);
        this.loadConsumption(id);
      }
    });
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

  protected openDemande(demandeId: number): void {
    const chauffeurId = this.currentChauffeurId;
    this.router.navigate(['/demandes', demandeId], { state: { from: 'chauffeur', chauffeurId } });
  }

  /** "Actualiser" on the refresh-toast — reloads the chauffeur and dismisses the toast. Never automatic. */
  protected reloadAfterRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
    if (this.currentChauffeurId !== null) {
      this.load(this.currentChauffeurId);
    }
  }

  /** ✕ dismiss on the refresh-toast — hides it without reloading. */
  protected dismissRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
  }

  /** Quick activate/deactivate toggle — bypasses the full edit form (same pattern as vehicle-detail.component.ts). */
  protected toggleActif(): void {
    const chauffeur = this.chauffeur();
    if (!chauffeur) {
      return;
    }
    const nextActif = !chauffeur.actif;
    const verb = nextActif ? 'réactiver' : 'désactiver';
    this.confirmDialog
      .confirm({ title: 'Confirmer', message: `Voulez-vous ${verb} le chauffeur "${chauffeur.nom}" ?` })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.chauffeurService.updateActif(chauffeur.id, nextActif).subscribe((updated) => {
          this.chauffeur.set(updated);
          this.notifications.success(nextActif ? 'Chauffeur réactivé.' : 'Chauffeur désactivé.');
        });
      });
  }

  protected deleteChauffeur(): void {
    const chauffeur = this.chauffeur();
    if (!chauffeur) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Supprimer le chauffeur',
        message: `Supprimer le chauffeur "${chauffeur.nom}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        // Same flow as the file library: leave the page now, the real DELETE only fires once the « Annuler » toast expires.
        const svc = this.chauffeurService;
        this.router.navigate(['/chauffeurs']);
        this.deferredDelete.scheduleDeletion({
          key: `chauffeurs:${chauffeur.id}`,
          message: `${chauffeur.nom} supprimé.`,
          delete$: () => svc.delete(chauffeur.id),
          onUndo: () => this.router.navigate(['/chauffeurs', chauffeur.id]),
        });
      });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.chauffeurService.get(id).subscribe({
      next: (chauffeur) => {
        this.chauffeur.set(chauffeur);
        this.loading.set(false);
        this.remoteUpdate.start(() => this.chauffeurService.getUpdatedAt(id), chauffeur.updatedAt);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadActivity(id: number): void {
    this.activityLogService.list({ subject_type: 'Chauffeur', subject_id: id, per_page: 5 }).subscribe({
      next: (response) => this.activity.set(response.data),
      error: () => this.activity.set([]),
    });
  }

  protected monthLabel(month: string): string {
    const [year, m] = month.split('-').map(Number);
    return new Date(year, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  }

  private loadConsumption(id: number): void {
    this.consumption.set(null);
    this.consumptionError.set(false);
    this.chauffeurService.getConsumption(id).subscribe({
      next: (consumption) => this.consumption.set(consumption),
      error: () => this.consumptionError.set(true),
    });
  }

  private loadDemandes(id: number): void {
    this.demandeCarburantService.list({ chauffeur_id: id, per_page: 10 }).subscribe({
      next: (response) => this.demandes.set(response.data),
      error: () => this.demandes.set([]),
    });
  }
}
