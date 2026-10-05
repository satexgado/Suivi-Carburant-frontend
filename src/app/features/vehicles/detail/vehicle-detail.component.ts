import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { VehicleService } from '../data/vehicle.service';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { VehicleOverview } from '../../../core/models/vehicle/vehicle-overview.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { DetailHeaderComponent, FcfaPipe, KpiTileComponent, RefreshToastComponent, SummarySentenceComponent } from '../../../shared';
import { InsightBarPoint, InsightBarsComponent } from '../../ravitaillement/validation/insight/insight-bars/insight-bars.component';

const fr = (value: number, decimals = 0): string => value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/**
 * Vehicle detail: header with the actions menu, a server-written summary sentence, four key figures, the monthly
 * consumption chart against the threshold, the latest pleins, who drives the vehicle and its characteristics. The figures
 * come from GET /vehicles/:id/overview (demande content: only asked of whoever may read ravitaillement).
 */
@Component({
  selector: 'app-vehicle-detail',
  imports: [
    RouterLink,
    DatePipe,
    NgTemplateOutlet,
    DsCardComponent,
    DsBadgeComponent,
    DsAvatarComponent,
    DsDropdownMenuComponent,
    DetailHeaderComponent,
    KpiTileComponent,
    SummarySentenceComponent,
    InsightBarsComponent,
    RefreshToastComponent,
    FcfaPipe,
  ],
  templateUrl: './vehicle-detail.component.html',
  styleUrl: './vehicle-detail.component.scss',
})
export class VehicleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly vehicleService = inject(VehicleService);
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
  protected readonly overview = signal<VehicleOverview | null>(null);
  protected readonly overviewLoading = signal(false);

  protected readonly canSeeDemandes = computed(() =>
    this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate])
  );

  protected readonly fr = fr;

  /** The six monthly bars: over the threshold they turn amber; a month with no usable interval draws nothing. */
  protected readonly chartPoints = computed<InsightBarPoint[]>(() => {
    const o = this.overview();
    if (!o) return [];
    return o.byMonth.map((m) => ({
      label: new Date(Number(m.month.slice(0, 4)), Number(m.month.slice(5, 7)) - 1, 1).toLocaleDateString('fr-FR', { month: 'short' }),
      value: m.value,
      display: m.value === null ? '—' : fr(m.value, 1),
      tone: m.value !== null && m.value > o.consumption.threshold ? 'warning' : 'neutral',
    }));
  });

  protected readonly chartThreshold = computed(() => {
    const o = this.overview();
    return o ? { value: o.consumption.threshold, label: `seuil ${fr(o.consumption.threshold, 1)}`, tone: 'warning' as const } : null;
  });

  protected readonly consumptionTone = computed(() => {
    const o = this.overview();
    return o && o.consumption.value !== null && o.consumption.value > o.consumption.threshold ? 'warning' : 'neutral';
  });

  /** « −20 % vs août » — the previous month is named, so the figure is not ambiguous. */
  protected readonly spendSub = computed(() => {
    const o = this.overview();
    if (!o) return '';
    const previous = new Date();
    previous.setDate(1);
    previous.setMonth(previous.getMonth() - 1);
    const name = previous.toLocaleDateString('fr-FR', { month: 'long' });
    if (o.spend.deltaPercent === null) return `Rien le mois dernier (${name})`;
    const sign = o.spend.deltaPercent > 0 ? '+' : o.spend.deltaPercent < 0 ? '−' : '';
    return `${sign}${Math.abs(o.spend.deltaPercent)} % vs ${name}`;
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentVehicleId = id;
      this.load(id);
      if (this.canSeeDemandes()) {
        this.loadOverview(id);
      }
    });
  }

  protected year(date?: string): string | null {
    return date ? new Date(date).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null;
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
          this.vehicle.set({ ...vehicle, ...updated });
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

  /** A failure leaves the page without its figures (header and characteristics stay) — never a toast. */
  private loadOverview(id: number): void {
    this.overviewLoading.set(true);
    this.overview.set(null);
    this.vehicleService.getOverview(id).subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.overviewLoading.set(false);
      },
      error: () => this.overviewLoading.set(false),
    });
  }
}
