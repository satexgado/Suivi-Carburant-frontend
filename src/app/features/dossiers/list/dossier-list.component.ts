import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { DossierService } from '../data/dossier.service';
import { Dossier, DossierFilter, DossierStatus } from '../../../core/models/dossier/dossier.model';
import { DOSSIER_STATUS_LABELS, AppRouteData } from '../../../core/config/route-data.types';
import { dossierStatusVariant } from '../../../core/utils/status-variant.util';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { AdminUserService } from '../../admin/users/data/admin-user.service';
import { AdminUser } from '../../../core/models/admin/admin-user.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { ImportExportService } from '../../admin/import-export/data/import-export.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { OfflineDossier, redactDossierFinancials } from '../../../core/utils/dossier-offline-redact.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';

/** Dossier row with client/vehicle names resolved up front — never looked up imperatively at render time (see load(), and the NG0100 bug this avoids in vehicle-list). */
interface DossierRow extends Dossier {
  clientName: string;
  vehicleLabel: string;
  processTemplateLabel: string;
}

/** Bloc 3 PWA — money fields never enter the offline snapshot, even though this list's template never renders them either. */
interface DossierListSnapshot {
  rows: OfflineDossier<DossierRow>[];
  meta: PaginationMeta | null;
}

@Component({
  selector: 'app-dossier-list',
  imports: [RouterLink, DatePipe, EmptyStateComponent, PreviewDrawerComponent, DsCardComponent, DsBadgeComponent, DsPaginationComponent, DsOfflineBannerComponent],
  templateUrl: './dossier-list.component.html',
  styleUrl: './dossier-list.component.scss',
})
export class DossierListComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);
  private readonly dossierService = inject(DossierService);
  private readonly userService = inject(AdminUserService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  /** Same per-status/vehicle scoping as offlineCacheKey — "Dossiers actifs" and "Finalisés" must never share a scroll position. */
  private scrollKey = 'dossier-list';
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
  /** Scoped to the route (Actifs vs Finalisés vs vehicle_id-filtered) so one screen's snapshot never leaks into another's. */
  private offlineCacheKey = 'dossiers-list';

  /** Bloc 3 PWA — always the redacted (money-free) shape; the list template never needed those fields. */
  protected readonly rows = signal<OfflineDossier<DossierRow>[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly title = signal('Dossiers');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  protected readonly statusVariant = dossierStatusVariant;

  /** Fixed-length placeholder array for skeleton rows/cards while loading(). */
  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);

  protected readonly filtersOpen = signal(false);
  protected readonly statusFilter = signal<DossierStatus | ''>('');
  protected readonly assigneeFilter = signal<number | ''>('');
  protected readonly assignableUsers = signal<AdminUser[]>([]);
  protected readonly activeFilterCount = computed(() => (this.statusFilter() ? 1 : 0) + (this.assigneeFilter() ? 1 : 0));
  protected readonly DOSSIER_STATUS_OPTIONS = Object.entries(DOSSIER_STATUS_LABELS) as [DossierStatus, { label: string }][];

  /** The status scope from the route tab (Actifs/Finalisés) — restored when the Statut filter is cleared. */
  private routeStatus: DossierStatus | 'active' | 'completed' | undefined;

  /** No fetch needed — the row already carries every field the preview shows (list response). */
  protected readonly previewOpen = signal(false);
  protected readonly previewDossier = signal<OfflineDossier<DossierRow> | null>(null);

  private filter: DossierFilter = { page: 1, per_page: 10 };

  ngOnInit(): void {
    const data = this.route.snapshot.data as AppRouteData;
    this.title.set(data.title ?? 'Dossiers');
    // Optional incoming filter (Bloc 8 — Détail véhicule "Voir tous les dossiers de ce véhicule").
    const vehicleId = Number(this.route.snapshot.queryParamMap.get('vehicle_id')) || undefined;
    this.routeStatus = data.dossierStatus;
    this.filter = { ...this.filter, status: data.dossierStatus, vehicle_id: vehicleId };
    this.offlineCacheKey = `dossiers-list:${data.dossierStatus ?? 'all'}:${vehicleId ?? 'none'}`;
    this.scrollKey = this.offlineCacheKey;

    // admin/users is admin-only server-side (Admin\UserController::index -> hasFullAccess()) —
    // only fetch it, and only show the Agent assigné filter field, for full-access users.
    if (this.authService.isFullAccess) {
      this.userService.list({ per_page: 100 }).subscribe((users) => {
        this.assignableUsers.set(users.data.filter((u) => u.role !== 'client'));
      });
    }

    this.load(true);
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(this.scrollKey, window.scrollY);
  }

  protected statusLabel(status: string): string {
    return DOSSIER_STATUS_LABELS[status as keyof typeof DOSSIER_STATUS_LABELS]?.label ?? status;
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

  protected onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as DossierStatus | '');
    this.applyFilters();
  }

  protected onAssigneeFilterChange(value: string): void {
    this.assigneeFilter.set(value === '' ? '' : Number(value));
    this.applyFilters();
  }

  protected clearFilters(): void {
    this.statusFilter.set('');
    this.assigneeFilter.set('');
    this.applyFilters();
  }

  private applyFilters(): void {
    const assignee = this.assigneeFilter();
    this.filter = {
      ...this.filter,
      status: this.statusFilter() || this.routeStatus,
      assignee_id: assignee === '' ? undefined : assignee,
      page: 1,
    };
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

  protected openDossierPreview(dossier: OfflineDossier<DossierRow>): void {
    this.previewDossier.set(dossier);
    this.previewOpen.set(true);
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  protected onExportExcel(): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.importExportService.exportData('dossiers', this.filter).subscribe((blob) => {
      downloadBlob(blob, 'dossiers_export.xlsx');
    });
  }

  protected onExportAll(): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.importExportService.exportData('dossiers', {}, true).subscribe((blob) => {
      downloadBlob(blob, 'dossiers_export.xlsx');
    });
  }

  /** Bloc 3 PWA — explicit message rather than a silent failure once a write action is attempted while serving the offline snapshot. */
  private blockIfOffline(): boolean {
    if (this.offlineMode()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.offlineMode();
  }

  protected deleteDossier(dossier: Pick<Dossier, 'id' | 'reference'>): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Supprimer le dossier',
        message: `Supprimer le dossier "${dossier.reference}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.dossierService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === dossier.id,
          key: `dossiers:${dossier.id}`,
          message: `Dossier ${dossier.reference} supprimé.`,
          delete$: () => svc.delete(dossier.id),
          onDeleted: () => this.load(),
        });
      });
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    // Client/vehicle/processTemplate come straight from the eager-loaded resource
    // fields (see DossierController@index) — no separate bulk fetches needed.
    this.dossierService.list(this.filter).subscribe({
      next: (dossiers) => {
        const rows = dossiers.data
          .map((d) =>
            redactDossierFinancials({
              ...d,
              clientName: d.client?.displayName ?? `Client #${d.clientId}`,
              vehicleLabel: d.vehicle ? `${d.vehicle.marque} ${d.vehicle.modele}` : `Véhicule #${d.vehicleId}`,
              processTemplateLabel: d.processTemplate?.label ?? `Modèle #${d.processTemplateId}`,
            })
          )
          .filter((r) => !this.undoToast.isPending(`dossiers:${r.id}`));
        this.rows.set(rows);
        this.meta.set(dossiers.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<DossierListSnapshot>(this.offlineCacheKey, { rows, meta: dossiers.meta });
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(this.scrollKey);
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
        const snapshot = this.offlineCache.get<DossierListSnapshot>(this.offlineCacheKey);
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
