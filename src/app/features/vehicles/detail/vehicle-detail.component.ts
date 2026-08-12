import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { VehicleService } from '../data/vehicle.service';
import { ClientService } from '../../clients/data/client.service';
import { DossierService } from '../../dossiers/data/dossier.service';
import { ActivityLogService } from '../../admin/activity-log/data/activity-log.service';
import { Vehicle, VehicleEcheance } from '../../../core/models/vehicle/vehicle.model';
import { Client } from '../../../core/models/client/client.model';
import { Dossier, FinancialStatus } from '../../../core/models/dossier/dossier.model';
import { ActivityLog } from '../../../core/models/admin/activity-log.model';
import { actionLabel, actionVariant } from '../../../core/utils/activity-log.util';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { vehicleTypeIcon, vehicleTypeLabel } from '../../../core/utils/vehicle-type.util';
import { DOSSIER_STATUS_LABELS } from '../../../core/config/route-data.types';
import { dossierStatusVariant } from '../../../core/utils/status-variant.util';
import { FINANCIAL_STATUS_LABELS, financialStatusVariant } from '../../../core/utils/financial-status.util';
import { expiryStatus } from '../../../core/utils/expiry-status.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { EmptyStateComponent, FileUploadComponent, FileUploadValue, UserLinkComponent, RefreshToastComponent } from '../../../shared';

/** Composite key identifying one échéance form slot on the page. */
function slotKey(vehicleId: number, documentTypeId: number): string {
  return `${vehicleId}-${documentTypeId}`;
}

@Component({
  selector: 'app-vehicle-detail',
  imports: [
    RouterLink,
    DatePipe,
    ReactiveFormsModule,
    DsCardComponent,
    DsBadgeComponent,
    EmptyStateComponent,
    FileUploadComponent,
    UserLinkComponent,
    RefreshToastComponent,
  ],
  templateUrl: './vehicle-detail.component.html',
  styleUrl: './vehicle-detail.component.scss',
})
export class VehicleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly vehicleService = inject(VehicleService);
  private readonly clientService = inject(ClientService);
  private readonly dossierService = inject(DossierService);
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
  protected readonly client = signal<Client | null>(null);
  protected readonly dossiers = signal<Dossier[]>([]);
  protected readonly loading = signal(true);
  protected readonly dossiersLoading = signal(true);
  protected readonly activity = signal<ActivityLog[]>([]);

  protected readonly typeIcon = vehicleTypeIcon;
  protected readonly typeLabel = vehicleTypeLabel;
  protected readonly statusVariant = dossierStatusVariant;
  protected readonly financialVariant = financialStatusVariant;
  protected readonly expiryStatus = expiryStatus;
  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  /** Which échéance's inline form is currently open, at most one at a time. */
  protected readonly openSlot = signal<string | null>(null);
  protected readonly submittingSlot = signal<string | null>(null);
  private readonly fileControls = new Map<string, FormControl<FileUploadValue | null>>();
  private readonly dateControls = new Map<string, FormControl<string>>();

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentVehicleId = id;
      this.load(id);
      this.loadDossiers(id);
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

  protected statusLabel(status: string): string {
    return DOSSIER_STATUS_LABELS[status as keyof typeof DOSSIER_STATUS_LABELS]?.label ?? status;
  }

  protected financialLabel(status: FinancialStatus): string {
    return FINANCIAL_STATUS_LABELS[status] ?? status;
  }

  protected fileControlFor(vehicle: Vehicle, echeance: VehicleEcheance): FormControl<FileUploadValue | null> {
    const key = slotKey(vehicle.id, echeance.documentTypeId);
    if (!this.fileControls.has(key)) {
      this.fileControls.set(key, new FormControl<FileUploadValue | null>(null));
    }
    return this.fileControls.get(key)!;
  }

  protected dateControlFor(vehicle: Vehicle, echeance: VehicleEcheance): FormControl<string> {
    const key = slotKey(vehicle.id, echeance.documentTypeId);
    if (!this.dateControls.has(key)) {
      this.dateControls.set(key, new FormControl<string>('', { nonNullable: true }));
    }
    return this.dateControls.get(key)!;
  }

  protected isSlotOpen(vehicle: Vehicle, echeance: VehicleEcheance): boolean {
    return this.openSlot() === slotKey(vehicle.id, echeance.documentTypeId);
  }

  protected isSlotSubmitting(vehicle: Vehicle, echeance: VehicleEcheance): boolean {
    return this.submittingSlot() === slotKey(vehicle.id, echeance.documentTypeId);
  }

  protected toggleSlot(vehicle: Vehicle, echeance: VehicleEcheance): void {
    const key = slotKey(vehicle.id, echeance.documentTypeId);
    this.openSlot.set(this.openSlot() === key ? null : key);
  }

  protected submitEcheance(vehicle: Vehicle, echeance: VehicleEcheance): void {
    const key = slotKey(vehicle.id, echeance.documentTypeId);
    const file = this.fileControlFor(vehicle, echeance).value?.file;
    const dateExpiration = this.dateControlFor(vehicle, echeance).value;
    if (!file || !dateExpiration) {
      return;
    }
    this.submittingSlot.set(key);
    this.vehicleService
      .attachDocument(vehicle.id, { documentTypeId: echeance.documentTypeId, dateExpiration, file })
      .subscribe({
        next: (updated) => {
          this.vehicle.set(updated);
          // Re-arm with the fresh updatedAt — this write itself bumps it (VehicleDocument::$touches),
          // so without this the next poll tick would flag the agent's own change as "someone else".
          if (this.currentVehicleId !== null) {
            this.remoteUpdate.start(() => this.vehicleService.getUpdatedAt(updated.id), updated.updatedAt);
          }
          this.fileControls.delete(key);
          this.dateControls.delete(key);
          this.openSlot.set(null);
          this.submittingSlot.set(null);
          this.notifications.success('Document ajouté.');
        },
        error: () => {
          this.submittingSlot.set(null);
          this.notifications.error("Impossible d'ajouter ce document.");
        },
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
        this.clientService.get(vehicle.clientId).subscribe((client) => this.client.set(client));
      },
      error: () => this.loading.set(false),
    });
  }

  private loadDossiers(id: number): void {
    this.dossiersLoading.set(true);
    this.dossierService.list({ vehicle_id: id, per_page: 20 }).subscribe({
      next: (response) => {
        this.dossiers.set(response.data);
        this.dossiersLoading.set(false);
      },
      error: () => this.dossiersLoading.set(false),
    });
  }

  private loadActivity(id: number): void {
    this.activityLogService.list({ subject_type: 'Vehicle', subject_id: id, per_page: 5 }).subscribe({
      next: (response) => this.activity.set(response.data),
      error: () => this.activity.set([]),
    });
  }
}
