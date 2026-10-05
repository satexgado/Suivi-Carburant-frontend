import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { Router, RouterLink } from '@angular/router';
import { EmptyStateComponent, ListViewMode, SortControlComponent, SortOption, ViewToggleComponent } from '../../../shared';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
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
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsFilterPopoverComponent } from '../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { ExportMenuComponent, ExportMenuOption } from '../../reporting/export-menu/export-menu.component';
import { ImportExportService } from '../../admin/import-export/data/import-export.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';

type ClientSortField = 'derniereDemandeDate' | 'consommationMoyenne' | 'anomalies30j';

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
    DsCardComponent,
    DsPaginationComponent,
    DsDropdownMenuComponent,
    DsBadgeComponent,
    DsFilterPopoverComponent,
    ExportMenuComponent,
    ViewToggleComponent,
    SortControlComponent,
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
  ],
  templateUrl: './vehicle-list.component.html',
  styleUrl: './vehicle-list.component.scss',
})
export class VehicleListComponent implements OnInit, OnDestroy {
  private readonly vehicleService = inject(VehicleService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly router = inject(Router);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'vehicle-list';
  private readonly importExportService = inject(ImportExportService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly typeVehiculeService = inject(TypeVehiculeService);
  protected readonly authService = inject(AuthService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  protected readonly Permission = Permission;

  /** T8 — grid (default) or table, persisted per user via WorkspaceProfileService. Local
   * signal seeded from the stored preference so a toggle is reflected immediately, without
   * waiting for the PATCH round trip. */
  protected readonly viewMode = signal<ListViewMode>(this.workspaceProfile.vehiclesViewMode());

  /** Server-side sort fields of the « Trier par » select (the VehicleController::applyFilters whitelist). */
  protected readonly sortOptions: SortOption[] = [
    { value: 'marque', label: 'Marque' },
    { value: 'modele', label: 'Modèle' },
    { value: 'immatriculation', label: 'Matricule' },
    { value: 'date_mise_en_circulation', label: 'Date de mise en circulation' },
  ];

  /** T8 — the 3 aggregate columns (last fill-up, average consumption, 30-day anomalies) are
   * not real Vehicle columns, so the backend can't ORDER BY them; they sort client-side over
   * the currently loaded page only (12 rows), while Plaque/Modèle keep using the server sort. */
  protected readonly clientSort = signal<{ field: ClientSortField; direction: 'asc' | 'desc' } | null>(null);

  protected readonly displayedRows = computed(() => {
    const rows = this.rows();
    const sort = this.clientSort();
    if (!sort || this.viewMode() !== 'table') return rows;
    const sign = sort.direction === 'asc' ? 1 : -1;
    // Rows without a value (never refueled / no usable distance) always sink to the bottom.
    return [...rows].sort((a, b) => {
      const av = a[sort.field] ?? null;
      const bv = b[sort.field] ?? null;
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return av < bv ? -sign : av > bv ? sign : 0;
    });
  });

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

  private filter: VehicleFilter = { page: 1, per_page: 12 };

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  /** F1 — auto-retry: reload once the browser comes back online while this screen is
   * still showing a stale cached snapshot, instead of leaving it stale until the user
   * manually refreshes. */
  private readonly reconnectEffect = effect(() => {
    if (this.networkStatus.online() && this.networkStatus.staleScreens().has(OFFLINE_CACHE_KEY)) {
      this.load();
    }
  });

  ngOnInit(): void {
    this.load(true);
    this.typeVehiculeService.list().subscribe((types) => this.typesVehicule.set(types));
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(VehicleListComponent.SCROLL_KEY, window.scrollY);
    this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
  }

  protected year(dateMiseEnCirculation?: string): string | null {
    return dateMiseEnCirculation ? new Date(dateMiseEnCirculation).getFullYear().toString() : null;
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected setViewMode(mode: ListViewMode): void {
    if (this.viewMode() === mode) return;
    this.viewMode.set(mode);
    this.clientSort.set(null);
    this.load();
    this.workspaceProfile.updateVehiclesViewMode(mode).subscribe({
      error: () => this.notifications.error("Impossible d'enregistrer votre préférence d'affichage."),
    });
  }

  /** Table header click — Plaque/Modèle sort server-side (same state as the "Trier par" select),
   * the aggregate columns sort client-side (see clientSort). Re-clicking flips the direction. */
  protected onHeaderSort(field: 'immatriculation' | 'modele' | ClientSortField): void {
    if (field === 'immatriculation' || field === 'modele') {
      this.clientSort.set(null);
      if (this.sortField() === field) {
        this.toggleSortDirection();
      } else {
        this.onSortFieldChange(field);
      }
      return;
    }
    const current = this.clientSort();
    this.clientSort.set({ field, direction: current?.field === field && current.direction === 'desc' ? 'asc' : 'desc' });
  }

  protected sortIndicator(field: string): 'asc' | 'desc' | null {
    const client = this.clientSort();
    if (client) return client.field === field ? client.direction : null;
    return this.sortField() === field ? this.sortDirection() : null;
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
        message: `Supprimer le véhicule ${vehicle.immatriculation ?? 'sans matricule'} (${vehicle.marque} ${vehicle.modele}) ?`,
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
        });
      });
  }

  protected readonly loadError = signal(false);

  protected retry(): void {
    this.load();
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.loadError.set(false);
    // with_usage only for the table view — the grid/selectors don't need the extra aggregate queries.
    const request: VehicleFilter = { ...this.filter, with_usage: this.viewMode() === 'table' || undefined };
    this.vehicleService.list(request).subscribe({
      next: (vehicles) => {
        const rows = vehicles.data.filter((r) => !this.undoToast.isPending(`vehicles:${r.id}`));
        this.rows.set(rows);
        this.meta.set(vehicles.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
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
        const snapshot = isNetworkFailure(err) ? this.offlineCache.get<VehicleListSnapshot>(OFFLINE_CACHE_KEY) : null;
        if (!snapshot) {
          this.loadError.set(true);
          this.rows.set([]);
          return;
        }
        this.rows.set(snapshot.data.rows);
        this.meta.set(snapshot.data.meta);
        this.offlineMode.set(true);
        this.offlineSyncedAt.set(snapshot.syncedAt);
        this.networkStatus.markScreenStale(OFFLINE_CACHE_KEY, snapshot.syncedAt);
      },
    });
  }
}
