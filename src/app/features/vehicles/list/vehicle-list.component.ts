import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { Router, RouterLink } from '@angular/router';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { VehicleService } from '../data/vehicle.service';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { VehicleFilter } from '../../../core/models/vehicle/vehicle-filter.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { TypeVehiculeService } from '../../admin/reference-data/data/type-vehicule.service';
import { AdminTypeVehicule } from '../../../core/models/admin/reference-data-admin.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsFilterPopoverComponent } from '../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { ExportMenuComponent, ExportMenuOption } from '../../reporting/export-menu/export-menu.component';
import { ImportExportService } from '../../admin/import-export/data/import-export.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';

interface VehicleListSnapshot {
  rows: Vehicle[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'vehicles-list';

@Component({
  selector: 'app-vehicle-list',
  imports: [
    RouterLink,
    EmptyStateComponent,
    PreviewDrawerComponent,
    DsCardComponent,
    DsPaginationComponent,
    DsOfflineBannerComponent,
    DsDropdownMenuComponent,
    DsBadgeComponent,
    DsFilterPopoverComponent,
    ExportMenuComponent,
  ],
  templateUrl: './vehicle-list.component.html',
  styleUrl: './vehicle-list.component.scss',
})
export class VehicleListComponent implements OnInit, OnDestroy {
  private readonly vehicleService = inject(VehicleService);
  protected readonly router = inject(Router);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'vehicle-list';
  private readonly importExportService = inject(ImportExportService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly typeVehiculeService = inject(TypeVehiculeService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<Vehicle[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  protected readonly typeFilter = signal<string>('');
  protected readonly typeCarburantFilter = signal<string>('');
  /** '' = tous, 'true'/'false' as a select value string, converted to a real boolean|undefined in applyFilters(). */
  protected readonly actifFilter = signal<string>('');
  protected readonly activeFilterCount = computed(
    () => (this.typeFilter() ? 1 : 0) + (this.typeCarburantFilter() ? 1 : 0) + (this.actifFilter() ? 1 : 0)
  );
  protected readonly typesVehicule = signal<AdminTypeVehicule[]>([]);

  /** Fixed-length placeholder array for skeleton cards while loading(). */
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  /** The 2 export scopes, now menu entries of one merged `app-export-menu` instead of
   * 2 separate toolbar buttons (see onExportRequested()). */
  protected readonly exportOptions: ExportMenuOption[] = [
    { value: 'displayed', label: 'Exporter les résultats affichés', icon: 'fas fa-file-export' },
    { value: 'all', label: 'Exporter tout (sans filtre)', icon: 'fas fa-file-excel' },
  ];

  /** No fetch needed — the row already carries every field the preview shows (list response). */
  protected readonly previewOpen = signal(false);
  protected readonly previewVehicle = signal<Vehicle | null>(null);

  private filter: VehicleFilter = { page: 1, per_page: 12 };

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  ngOnInit(): void {
    this.load(true);
    this.typeVehiculeService.list().subscribe((types) => this.typesVehicule.set(types));
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(VehicleListComponent.SCROLL_KEY, window.scrollY);
  }

  protected year(dateMiseEnCirculation?: string): string | null {
    return dateMiseEnCirculation ? new Date(dateMiseEnCirculation).getFullYear().toString() : null;
  }

  protected openVehiclePreview(vehicle: Vehicle): void {
    this.previewVehicle.set(vehicle);
    this.previewOpen.set(true);
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected onSortFieldChange(field: string): void {
    this.sortField.set(field || null);
    this.sortDirection.set('asc');
    this.filter = { ...this.filter, sort: field || undefined, direction: field ? 'asc' : undefined, page: 1 };
    this.load();
  }

  protected toggleSortDirection(): void {
    const next = this.sortDirection() === 'asc' ? 'desc' : 'asc';
    this.sortDirection.set(next);
    this.filter = { ...this.filter, direction: next };
    this.load();
  }

  protected onTypeFilterChange(value: string): void {
    this.typeFilter.set(value);
    this.applyFilters();
  }

  protected onTypeCarburantFilterChange(value: string): void {
    this.typeCarburantFilter.set(value);
    this.applyFilters();
  }

  protected onActifFilterChange(value: string): void {
    this.actifFilter.set(value);
    this.applyFilters();
  }

  protected clearFilters(): void {
    this.typeFilter.set('');
    this.typeCarburantFilter.set('');
    this.actifFilter.set('');
    this.applyFilters();
  }

  private applyFilters(): void {
    const actif = this.actifFilter();
    this.filter = {
      ...this.filter,
      type: this.typeFilter() || undefined,
      type_carburant: this.typeCarburantFilter() || undefined,
      actif: actif === '' ? undefined : actif === 'true',
      page: 1,
    };
    this.load();
  }

  protected onExportRequested(scope: string): void {
    if (this.blockIfOffline()) {
      return;
    }
    const all = scope === 'all';
    this.importExportService.exportData('vehicles', all ? {} : this.filter, all).subscribe((blob) => {
      downloadBlob(blob, 'vehicles_export.xlsx');
    });
  }

  /** Bloc 3 PWA — explicit message rather than a silent failure once a write action is attempted while serving the offline snapshot. */
  private blockIfOffline(): boolean {
    if (this.offlineMode()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.offlineMode();
  }

  /** Quick activate/deactivate toggle — bypasses the full edit form (see plan: same pattern as Admin/UserController::updateStatus()). */
  protected toggleActif(vehicle: Vehicle): void {
    if (this.blockIfOffline()) {
      return;
    }
    const nextActif = !vehicle.actif;
    const verb = nextActif ? 'réactiver' : 'désactiver';
    this.confirmDialog
      .confirm({ title: 'Confirmer', message: `Voulez-vous ${verb} le véhicule "${vehicle.marque} ${vehicle.modele}" ?` })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.vehicleService.updateActif(vehicle.id, nextActif).subscribe((updated) => {
          this.rows.update((rows) => rows.map((r) => (r.id === updated.id ? updated : r)));
          this.notifications.success(nextActif ? 'Véhicule réactivé.' : 'Véhicule désactivé.');
        });
      });
  }

  protected deleteVehicle(vehicle: Vehicle): void {
    if (this.blockIfOffline()) {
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
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === vehicle.id,
          key: `vehicles:${vehicle.id}`,
          message: `${vehicle.marque} ${vehicle.modele} supprimé.`,
          delete$: () => svc.delete(vehicle.id),
          onDeleted: () => this.load(),
          onError: (err) => this.notifications.error((err as { error?: { message?: string } })?.error?.message ?? 'La suppression a échoué.'),
        });
      });
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.vehicleService.list(this.filter).subscribe({
      next: (vehicles) => {
        const rows = vehicles.data.filter((r) => !this.undoToast.isPending(`vehicles:${r.id}`));
        this.rows.set(rows);
        this.meta.set(vehicles.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<VehicleListSnapshot>(OFFLINE_CACHE_KEY, { rows, meta: vehicles.meta });
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(VehicleListComponent.SCROLL_KEY);
          if (savedScrollTop !== null) {
            setTimeout(() => window.scrollTo({ top: savedScrollTop }));
          }
        }
      },
      error: (err) => {
        this.loading.set(false);
        if (!isNetworkFailure(err)) {
          return;
        }
        const snapshot = this.offlineCache.get<VehicleListSnapshot>(OFFLINE_CACHE_KEY);
        if (!snapshot) {
          return;
        }
        this.rows.set(snapshot.data.rows);
        this.meta.set(snapshot.data.meta);
        this.offlineMode.set(true);
        this.offlineSyncedAt.set(snapshot.syncedAt);
      },
    });
  }
}
