import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { EmptyStateComponent, PreviewDrawerComponent, UserLinkComponent, RefreshToastComponent } from '../../../shared';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { ClientService } from '../data/client.service';
import { VehicleService } from '../../vehicles/data/vehicle.service';
import { DossierService } from '../../dossiers/data/dossier.service';
import { ActivityLogService } from '../../admin/activity-log/data/activity-log.service';
import { Client } from '../../../core/models/client/client.model';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { Dossier, FinancialStatus } from '../../../core/models/dossier/dossier.model';
import { ActivityLog } from '../../../core/models/admin/activity-log.model';
import { clientDisplayName } from '../../../core/utils/client-display-name.util';
import { actionLabel, actionVariant } from '../../../core/utils/activity-log.util';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { vehicleTypeIcon, vehicleTypeLabel } from '../../../core/utils/vehicle-type.util';
import { dossierStatusVariant } from '../../../core/utils/status-variant.util';
import { DOSSIER_STATUS_LABELS } from '../../../core/config/route-data.types';
import { FINANCIAL_STATUS_LABELS, financialStatusVariant } from '../../../core/utils/financial-status.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';

@Component({
  selector: 'app-client-detail',
  imports: [
    RouterLink,
    DatePipe,
    EmptyStateComponent,
    PreviewDrawerComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsAvatarComponent,
    UserLinkComponent,
    RefreshToastComponent,
  ],
  templateUrl: './client-detail.component.html',
  styleUrl: './client-detail.component.scss',
})
export class ClientDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly clientService = inject(ClientService);
  private readonly vehicleService = inject(VehicleService);
  private readonly dossierService = inject(DossierService);
  private readonly activityLogService = inject(ActivityLogService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  /** Concurrent-edit detection — see loadClient()/reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;
  private currentClientId: number | null = null;

  protected readonly client = signal<Client | null>(null);
  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly dossiers = signal<Dossier[]>([]);
  protected readonly loading = signal(true);
  protected readonly vehiclesLoading = signal(true);
  protected readonly dossiersLoading = signal(true);
  protected readonly previewDossier = signal<Dossier | null>(null);
  protected readonly previewVehicle = signal<Vehicle | null>(null);
  protected readonly activity = signal<ActivityLog[]>([]);

  protected readonly typeIcon = vehicleTypeIcon;
  protected readonly typeLabel = vehicleTypeLabel;
  protected readonly statusVariant = dossierStatusVariant;
  protected readonly financialVariant = financialStatusVariant;
  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  /** Derived client-side from the already-loaded dossier list — same principle as
   * OverdueDossiersQuery on the backend (a computed value, not a stored column, so it's
   * filtered over an already-fetched collection rather than pushed into SQL). */
  protected readonly unpaidCount = computed(() => this.dossiers().filter((d) => d.statutFinancier !== FinancialStatus.Paye).length);

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentClientId = id;
      this.loadClient(id);
      this.loadVehicles(id);
      this.loadDossiers(id);
      if (this.authService.isFullAccess) {
        this.loadActivity(id);
      }
    });
  }

  /** "Actualiser" on the refresh-toast — reloads the client and dismisses the toast. Never automatic. */
  protected reloadAfterRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
    if (this.currentClientId !== null) {
      this.loadClient(this.currentClientId);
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

  protected openDossierPreview(dossier: Dossier): void {
    this.previewDossier.set(dossier);
  }

  protected closeDossierPreview(): void {
    this.previewDossier.set(null);
  }

  protected openVehiclePreview(vehicle: Vehicle): void {
    this.previewVehicle.set(vehicle);
  }

  protected closeVehiclePreview(): void {
    this.previewVehicle.set(null);
  }

  protected readonly displayName = clientDisplayName;

  protected deleteClient(): void {
    const client = this.client();
    if (!client) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Supprimer le client',
        message: `Supprimer le client "${this.displayName(client)}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const name = this.displayName(client);
        const svc = this.clientService;
        this.router.navigate(['/clients']);
        this.deferredDelete.scheduleDeletion({
          key: `clients:${client.id}`,
          message: `${name} supprimé.`,
          delete$: () => svc.delete(client.id),
          onUndo: () => this.router.navigate(['/clients', client.id]),
        });
      });
  }

  private loadClient(id: number): void {
    this.loading.set(true);
    this.clientService.get(id).subscribe({
      next: (client) => {
        this.client.set(client);
        this.loading.set(false);
        this.remoteUpdate.start(() => this.clientService.getUpdatedAt(id), client.updatedAt);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadVehicles(id: number): void {
    this.vehiclesLoading.set(true);
    this.vehicleService.list({ client_id: id, per_page: 50 }).subscribe({
      next: (response) => {
        this.vehicles.set(response.data);
        this.vehiclesLoading.set(false);
      },
      error: () => this.vehiclesLoading.set(false),
    });
  }

  private loadDossiers(id: number): void {
    this.dossiersLoading.set(true);
    this.dossierService.list({ client_id: id, per_page: 50 }).subscribe({
      next: (response) => {
        this.dossiers.set(response.data);
        this.dossiersLoading.set(false);
      },
      error: () => this.dossiersLoading.set(false),
    });
  }

  private loadActivity(id: number): void {
    this.activityLogService.list({ subject_type: 'Client', subject_id: id, per_page: 5 }).subscribe({
      next: (response) => this.activity.set(response.data),
      error: () => this.activity.set([]),
    });
  }
}
