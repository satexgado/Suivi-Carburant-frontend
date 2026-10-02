import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { VehicleService } from '../data/vehicle.service';
import { ActivityLogService } from '../../admin/activity-log/data/activity-log.service';
import { DemandeCarburantService } from '../../ravitaillement/data/demande-carburant.service';
import { Vehicle, VehicleConsumption } from '../../../core/models/vehicle/vehicle.model';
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
  selector: 'app-vehicle-detail',
  imports: [RouterLink, DatePipe, DsCardComponent, DsBadgeComponent, UserLinkComponent, RefreshToastComponent, FcfaPipe],
  templateUrl: './vehicle-detail.component.html',
  styleUrl: './vehicle-detail.component.scss',
})
export class VehicleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly vehicleService = inject(VehicleService);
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
  private currentVehicleId: number | null = null;

  protected readonly vehicle = signal<Vehicle | null>(null);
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
      this.currentVehicleId = id;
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

  protected monthLabel(month: string): string {
    const [year, m] = month.split('-').map(Number);
    return new Date(year, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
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
    const vehicleId = this.currentVehicleId;
    this.router.navigate(['/demandes', demandeId], { state: { from: 'vehicule', vehicleId } });
  }

  /** "Actualiser" on the refresh-toast — reloads the vehicle and dismisses the toast. Never automatic. */
  protected reloadAfterRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
    if (this.currentVehicleId !== null) {
      this.load(this.currentVehicleId);
    }
  }

  /** ✕ dismiss on the refresh-toast — hides it without reloading. */
  protected dismissRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
  }

  /** Quick activate/deactivate toggle — bypasses the full edit form (see plan: same pattern as Admin/UserController::updateStatus()). */
  protected toggleActif(): void {
    const vehicle = this.vehicle();
    if (!vehicle) {
      return;
    }
    const nextActif = !vehicle.actif;
    const verb = nextActif ? 'réactiver' : 'désactiver';
    this.confirmDialog
      .confirm({ title: 'Confirmer', message: `Voulez-vous ${verb} le véhicule "${vehicle.marque} ${vehicle.modele}" ?` })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.vehicleService.updateActif(vehicle.id, nextActif).subscribe((updated) => {
          this.vehicle.set(updated);
          // Re-arm the concurrent-edit watcher against the new updatedAt — otherwise the
          // next poll compares against the stale baseline from load() and this self-triggered
          // change falsely surfaces as "modified by someone else" (same as load()'s own start() call).
          this.remoteUpdate.start(() => this.vehicleService.getUpdatedAt(vehicle.id), updated.updatedAt);
          this.notifications.success(nextActif ? 'Véhicule réactivé.' : 'Véhicule désactivé.');
        });
      });
  }

  protected deleteVehicle(): void {
    const vehicle = this.vehicle();
    if (!vehicle) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Supprimer le véhicule',
        message: `Supprimer le véhicule ${vehicle.immatriculation ?? 'sans matricule'} (${vehicle.marque} ${vehicle.modele}) ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.vehicleService;
        this.router.navigate(['/vehicles']);
        this.deferredDelete.scheduleDeletion({
          key: `vehicles:${vehicle.id}`,
          message: `${vehicle.marque} ${vehicle.modele} supprimé.`,
          delete$: () => svc.delete(vehicle.id),
          onUndo: () => this.router.navigate(['/vehicles', vehicle.id]),
        });
      });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.vehicleService.get(id).subscribe({
      next: (vehicle) => {
        this.vehicle.set(vehicle);
        this.loading.set(false);
        this.remoteUpdate.start(() => this.vehicleService.getUpdatedAt(id), vehicle.updatedAt);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadActivity(id: number): void {
    this.activityLogService.list({ subject_type: 'Vehicle', subject_id: id, per_page: 5 }).subscribe({
      next: (response) => this.activity.set(response.data),
      error: () => this.activity.set([]),
    });
  }

  private loadDemandes(id: number): void {
    this.demandeCarburantService.list({ vehicle_id: id, per_page: 10 }).subscribe({
      next: (response) => this.demandes.set(response.data),
      error: () => this.demandes.set([]),
    });
  }

  private loadConsumption(id: number): void {
    this.vehicleService.getConsumption(id).subscribe({
      next: (consumption) => this.consumption.set(consumption),
      error: () => this.consumptionError.set(true),
    });
  }
}
