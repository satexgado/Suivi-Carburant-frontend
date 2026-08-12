import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { VehicleService } from '../data/vehicle.service';
import { ActivityLogService } from '../../admin/activity-log/data/activity-log.service';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { ActivityLog } from '../../../core/models/admin/activity-log.model';
import { actionLabel, actionVariant } from '../../../core/utils/activity-log.util';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { vehicleTypeIcon, vehicleTypeLabel } from '../../../core/utils/vehicle-type.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { UserLinkComponent, RefreshToastComponent } from '../../../shared';

@Component({
  selector: 'app-vehicle-detail',
  imports: [RouterLink, DatePipe, DsCardComponent, DsBadgeComponent, UserLinkComponent, RefreshToastComponent],
  templateUrl: './vehicle-detail.component.html',
  styleUrl: './vehicle-detail.component.scss',
})
export class VehicleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly vehicleService = inject(VehicleService);
  private readonly activityLogService = inject(ActivityLogService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  /** Concurrent-edit detection — see load()/reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;
  private currentVehicleId: number | null = null;

  protected readonly vehicle = signal<Vehicle | null>(null);
  protected readonly loading = signal(true);
  protected readonly activity = signal<ActivityLog[]>([]);

  protected readonly typeIcon = vehicleTypeIcon;
  protected readonly typeLabel = vehicleTypeLabel;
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
    });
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

  protected deleteVehicle(): void {
    const vehicle = this.vehicle();
    if (!vehicle) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Supprimer le véhicule',
        message: `Supprimer le véhicule "${vehicle.marque} ${vehicle.modele}" ?`,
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
}
