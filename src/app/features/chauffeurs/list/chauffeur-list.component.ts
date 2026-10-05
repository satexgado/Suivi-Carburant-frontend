import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { Router, RouterLink } from '@angular/router';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { EmptyStateComponent, ListViewMode, SortControlComponent, SortOption, ViewToggleComponent } from '../../../shared';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { ChauffeurService } from '../data/chauffeur.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { ChauffeurFilter } from '../../../core/models/chauffeur/chauffeur-filter.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { SiteService } from '../../admin/reference-data/data/site.service';
import { AdminSite } from '../../../core/models/admin/reference-data-admin.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { DsFilterPopoverComponent } from '../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { ExportMenuComponent, ExportMenuOption } from '../../reporting/export-menu/export-menu.component';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';

type ClientSortField = 'derniereDemandeDate' | 'consommationMoyenne' | 'anomalies30j';

interface ChauffeurListSnapshot {
  rows: Chauffeur[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'chauffeurs-list';

/**
 * Chauffeurs list — works exactly like the vehicles list (cards / table toggle remembered per user, server sort,
 * filters popover, Excel export for full access, one actions menu on cards and rows, error / empty / offline states).
 * The look comes from styles/_entity-list.scss, shared with vehicle-list.
 */
@Component({
  selector: 'app-chauffeur-list',
  imports: [
    RouterLink,
    EmptyStateComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsPaginationComponent,
    DsDropdownMenuComponent,
    DsFilterPopoverComponent,
    ExportMenuComponent,
    ViewToggleComponent,
    SortControlComponent,
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
  ],
  templateUrl: './chauffeur-list.component.html',
  styleUrl: './chauffeur-list.component.scss',
})
export class ChauffeurListComponent implements OnInit, OnDestroy {
  private readonly chauffeurService = inject(ChauffeurService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly siteService = inject(SiteService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private static readonly SCROLL_KEY = 'chauffeur-list';
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  /** Cards (default) or table, remembered per user; the local signal reflects a toggle without waiting for the PATCH. */
  protected readonly viewMode = signal<ListViewMode>(this.workspaceProfile.chauffeursViewMode());

  /** Server-side sort fields of the « Trier par » select (the ChauffeurController::applyFilters whitelist). */
  protected readonly sortOptions: SortOption[] = [
    { value: 'nom', label: 'Nom' },
    { value: 'telephone', label: 'Téléphone' },
    { value: 'created_at', label: 'Date de création' },
  ];

  /** The 3 usage columns are not real columns, so they sort client-side over the loaded page only (like the vehicles table). */
  protected readonly clientSort = signal<{ field: ClientSortField; direction: 'asc' | 'desc' } | null>(null);

  protected readonly displayedRows = computed(() => {
    const rows = this.rows();
    const sort = this.clientSort();
    if (!sort || this.viewMode() !== 'table') return rows;
    const sign = sort.direction === 'asc' ? 1 : -1;
    // Rows without a value (never refuelled / no usable distance) always sink to the bottom.
    return [...rows].sort((a, b) => {
      const av = a[sort.field] ?? null;
      const bv = b[sort.field] ?? null;
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return av < bv ? -sign : av > bv ? sign : 0;
    });
  });

  /** True once a load falls back to the last known snapshot after a network failure: writes are then blocked. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);
  protected readonly loadError = signal(false);

  protected readonly rows = signal<Chauffeur[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  /** '' = tous, 'true'/'false' as a select value string, converted to a real boolean|undefined in applyFilters(). */
  protected readonly actifFilter = signal<string>('');
  protected readonly siteFilter = signal<string>('');
  protected readonly activeFilterCount = computed(() => (this.actifFilter() ? 1 : 0) + (this.siteFilter() ? 1 : 0));
  protected readonly sites = signal<AdminSite[]>([]);

  /** Fixed-length placeholder array for skeletons while loading(). */
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  protected readonly exportOptions: ExportMenuOption[] = [
    { value: 'displayed', label: 'Exporter les résultats affichés', icon: 'fas fa-file-export' },
    { value: 'all', label: 'Exporter tout (sans filtre)', icon: 'fas fa-file-excel' },
  ];

  private filter: ChauffeurFilter = { page: 1, per_page: 12 };

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  /** Auto-retry: reload once the browser comes back online while this screen still shows a stale cached snapshot. */
  private readonly reconnectEffect = effect(() => {
    if (this.networkStatus.online() && this.networkStatus.staleScreens().has(OFFLINE_CACHE_KEY)) {
      this.load();
    }
  });

  ngOnInit(): void {
    this.load(true);
    this.siteService.list().subscribe((sites) => this.sites.set(sites));
  }

  /** Remembers the scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(ChauffeurListComponent.SCROLL_KEY, window.scrollY);
    this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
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
    this.workspaceProfile.updateChauffeursViewMode(mode).subscribe({
      error: () => this.notifications.error("Impossible d'enregistrer votre préférence d'affichage."),
    });
  }

  /** Table header click — Nom / Téléphone sort server-side (same state as the « Trier par » select), the usage columns
   * client-side (see clientSort). Re-clicking flips the direction. */
  protected onHeaderSort(field: 'nom' | 'telephone' | ClientSortField): void {
    if (field === 'nom' || field === 'telephone') {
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
    this.clientSort.set(null);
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

  protected onActifFilterChange(value: string): void {
    this.actifFilter.set(value);
    this.applyFilters();
  }

  protected onSiteFilterChange(value: string): void {
    this.siteFilter.set(value);
    this.applyFilters();
  }

  protected clearFilters(): void {
    this.actifFilter.set('');
    this.siteFilter.set('');
    this.applyFilters();
  }

  private applyFilters(): void {
    const actif = this.actifFilter();
    const site = this.siteFilter();
    this.filter = {
      ...this.filter,
      actif: actif === '' ? undefined : actif === 'true',
      site_id: site === '' ? undefined : Number(site),
      page: 1,
    };
    this.load();
  }

  protected onExportRequested(scope: string): void {
    if (this.blockIfOffline()) {
      return;
    }
    const all = scope === 'all';
    // `with_usage` is a display detail of the table, not a filter of the export.
    const { with_usage: _withUsage, ...filters } = this.filter;
    this.chauffeurService.exportData(all ? {} : filters, all).subscribe((blob) => {
      downloadBlob(blob, 'chauffeurs_export.xlsx');
    });
  }

  /** Explicit message rather than a silent failure once a write action is attempted while serving the offline snapshot. */
  private blockIfOffline(): boolean {
    if (this.offlineMode()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.offlineMode();
  }

  /** Quick activate/deactivate toggle — bypasses the full edit form (same pattern as vehicle-list.component.ts). */
  protected toggleActif(chauffeur: Chauffeur): void {
    if (this.blockIfOffline()) {
      return;
    }
    const nextActif = !chauffeur.actif;
    const verb = nextActif ? 'réactiver' : 'désactiver';
    this.confirmDialog
      .confirm({ title: 'Confirmer', message: `Voulez-vous ${verb} le chauffeur "${chauffeur.nom}" ?` })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.chauffeurService.updateActif(chauffeur.id, nextActif).subscribe((updated) => {
          // The usage columns only come with the list: keep them when the row is replaced by the toggle's answer.
          this.rows.update((rows) => rows.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
          this.notifications.success(nextActif ? 'Chauffeur réactivé.' : 'Chauffeur désactivé.');
        });
      });
  }

  protected deleteChauffeur(chauffeur: Chauffeur): void {
    if (this.blockIfOffline()) {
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
        const svc = this.chauffeurService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === chauffeur.id,
          key: `chauffeurs:${chauffeur.id}`,
          message: `${chauffeur.nom} supprimé.`,
          delete$: () => svc.delete(chauffeur.id),
          onDeleted: () => this.load(),
        });
      });
  }

  protected retry(): void {
    this.load();
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.loadError.set(false);
    // with_usage only for the table view — the cards don't need the extra aggregate queries.
    const request: ChauffeurFilter = { ...this.filter, with_usage: this.viewMode() === 'table' || undefined };
    this.chauffeurService.list(request).subscribe({
      next: (chauffeurs) => {
        const rows = chauffeurs.data.filter((r) => !this.undoToast.isPending(`chauffeurs:${r.id}`));
        this.rows.set(rows);
        this.meta.set(chauffeurs.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
        this.offlineCache.save<ChauffeurListSnapshot>(OFFLINE_CACHE_KEY, { rows, meta: chauffeurs.meta });
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(ChauffeurListComponent.SCROLL_KEY);
          if (savedScrollTop !== null) {
            setTimeout(() => window.scrollTo({ top: savedScrollTop }));
          }
        }
      },
      error: (err) => {
        this.loading.set(false);
        const snapshot = isNetworkFailure(err) ? this.offlineCache.get<ChauffeurListSnapshot>(OFFLINE_CACHE_KEY) : null;
        if (!snapshot) {
          // A failed load must not look like an empty list, nor keep a stale pager.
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
