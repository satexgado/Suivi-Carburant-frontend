import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { EmptyStateComponent, UserLinkComponent, RefreshToastComponent } from '../../../shared';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { TitulaireService } from '../../vehicles/data/titulaire.service';
import { VehicleService } from '../../vehicles/data/vehicle.service';
import { DossierService } from '../../dossiers/data/dossier.service';
import { ActivityLogService } from '../../admin/activity-log/data/activity-log.service';
import { AuthService } from '../../../core/services/auth.service';
import { Titulaire, TitulaireType } from '../../../core/models/titulaire/titulaire.model';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { Dossier, FinancialStatus } from '../../../core/models/dossier/dossier.model';
import { ActivityLog } from '../../../core/models/admin/activity-log.model';
import { vehicleTypeIcon, vehicleTypeLabel } from '../../../core/utils/vehicle-type.util';
import { dossierStatusVariant } from '../../../core/utils/status-variant.util';
import { FINANCIAL_STATUS_LABELS, financialStatusVariant } from '../../../core/utils/financial-status.util';
import { DOSSIER_STATUS_LABELS } from '../../../core/config/route-data.types';
import { actionLabel, actionVariant } from '../../../core/utils/activity-log.util';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';

@Component({
  selector: 'app-titulaire-detail',
  imports: [
    RouterLink,
    DatePipe,
    EmptyStateComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsAvatarComponent,
    UserLinkComponent,
    RefreshToastComponent,
  ],
  templateUrl: './titulaire-detail.component.html',
  styleUrl: './titulaire-detail.component.scss',
})
export class TitulaireDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly titulaireService = inject(TitulaireService);
  private readonly vehicleService = inject(VehicleService);
  private readonly dossierService = inject(DossierService);
  private readonly activityLogService = inject(ActivityLogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;
  protected readonly TitulaireType = TitulaireType;

  /** Concurrent-edit detection — see loadTitulaire()/reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;
  private currentTitulaireId: number | null = null;

  protected readonly titulaire = signal<Titulaire | null>(null);
  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly dossiers = signal<Dossier[]>([]);
  protected readonly loading = signal(true);
  protected readonly vehiclesLoading = signal(true);
  protected readonly dossiersLoading = signal(true);
  protected readonly activity = signal<ActivityLog[]>([]);

  protected readonly typeIcon = vehicleTypeIcon;
  protected readonly typeLabel = vehicleTypeLabel;
  protected readonly statusVariant = dossierStatusVariant;
  protected readonly financialVariant = financialStatusVariant;
  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentTitulaireId = id;
      this.loadTitulaire(id);
      this.loadVehicles(id);
      this.loadDossiers(id);
      if (this.authService.isFullAccess) {
        this.loadActivity(id);
      }
    });
  }

  /** "Actualiser" on the refresh-toast — reloads the titulaire and dismisses the toast. Never automatic. */
  protected reloadAfterRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
    if (this.currentTitulaireId !== null) {
      this.loadTitulaire(this.currentTitulaireId);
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

  private loadTitulaire(id: number): void {
    this.loading.set(true);
    this.titulaireService.get(id).subscribe({
      next: (titulaire) => {
        this.titulaire.set(titulaire);
        this.loading.set(false);
        this.remoteUpdate.start(() => this.titulaireService.getUpdatedAt(id), titulaire.updatedAt);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadVehicles(id: number): void {
    this.vehiclesLoading.set(true);
    this.vehicleService.list({ titulaire_id: id, per_page: 50 }).subscribe({
      next: (response) => {
        this.vehicles.set(response.data);
        this.vehiclesLoading.set(false);
      },
      error: () => this.vehiclesLoading.set(false),
    });
  }

  private loadDossiers(id: number): void {
    this.dossiersLoading.set(true);
    this.dossierService.list({ titulaire_id: id, per_page: 50 }).subscribe({
      next: (response) => {
        this.dossiers.set(response.data);
        this.dossiersLoading.set(false);
      },
      error: () => this.dossiersLoading.set(false),
    });
  }

  private loadActivity(id: number): void {
    this.activityLogService.list({ subject_type: 'Titulaire', subject_id: id, per_page: 5 }).subscribe({
      next: (response) => this.activity.set(response.data),
      error: () => this.activity.set([]),
    });
  }
}
