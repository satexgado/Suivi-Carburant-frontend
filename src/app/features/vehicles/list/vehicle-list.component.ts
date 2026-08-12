import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { VehicleService } from '../data/vehicle.service';
import { Vehicle, VehicleType } from '../../../core/models/vehicle/vehicle.model';
import { VehicleFilter } from '../../../core/models/vehicle/vehicle-filter.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { vehicleTypeIcon, vehicleTypeLabel } from '../../../core/utils/vehicle-type.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { ImportExportService } from '../../admin/import-export/data/import-export.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';

/** Vehicle row with its owner's name resolved up front — never looked up imperatively at render time (see load()). */
interface VehicleRow extends Vehicle {
  ownerName: string;
}

interface VehicleListSnapshot {
  rows: VehicleRow[];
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
    DsAvatarComponent,
    DsPaginationComponent,
    DsOfflineBannerComponent,
    DsDropdownMenuComponent,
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
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  @ViewChild('filtersRef') private readonly filtersRef?: ElementRef<HTMLElement>;

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<VehicleRow[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  protected readonly filtersOpen = signal(false);
  protected readonly typeFilter = signal<VehicleType | ''>('');
  protected readonly activeFilterCount = computed(() => (this.typeFilter() ? 1 : 0));

  /** Fixed-length placeholder array for skeleton cards while loading(). */
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  /** No fetch needed — the row already carries every field the preview shows (list response). */
  protected readonly previewOpen = signal(false);
  protected readonly previewVehicle = signal<VehicleRow | null>(null);

  private filter: VehicleFilter = { page: 1, per_page: 12 };

  ngOnInit(): void {
    this.load(true);
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(VehicleListComponent.SCROLL_KEY, window.scrollY);
  }

  protected readonly typeIcon = vehicleTypeIcon;
  protected readonly typeLabel = vehicleTypeLabel;

  protected year(dateMiseEnCirculation?: string): string | null {
    return dateMiseEnCirculation ? new Date(dateMiseEnCirculation).getFullYear().toString() : null;
  }

  protected openVehiclePreview(vehicle: VehicleRow): void {
    this.previewVehicle.set(vehicle);
    this.previewOpen.set(true);
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.filter = { ...this.filter, search: value, page: 1 };
    this.load();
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

  protected toggleFiltersPanel(): void {
    this.filtersOpen.update((v) => !v);
  }

  protected onTypeFilterChange(value: string): void {
    this.typeFilter.set(value as VehicleType | '');
    this.applyFilters();
  }

  protected clearFilters(): void {
    this.typeFilter.set('');
    this.applyFilters();
  }

  private applyFilters(): void {
    this.filter = { ...this.filter, type: this.typeFilter() || undefined, page: 1 };
    this.load();
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (this.filtersOpen() && target instanceof Node && !this.filtersRef?.nativeElement.contains(target)) {
      this.filtersOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.filtersOpen.set(false);
  }

  protected onExportExcel(): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.importExportService.exportData('vehicles', this.filter).subscribe((blob) => {
      downloadBlob(blob, 'vehicles_export.xlsx');
    });
  }

  protected onExportAll(): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.importExportService.exportData('vehicles', {}, true).subscribe((blob) => {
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
        });
      });
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    // Owner name comes straight from the eager-loaded `client` field (see
    // VehicleController@index) — no separate bulk client-list fetch needed.
    this.vehicleService.list(this.filter).subscribe({
      next: (vehicles) => {
        const rows = vehicles.data
          .map((v) => ({ ...v, ownerName: v.client?.displayName ?? `Client #${v.clientId}` }))
          .filter((r) => !this.undoToast.isPending(`vehicles:${r.id}`));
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
