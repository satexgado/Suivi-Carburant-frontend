import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { ClientService } from '../data/client.service';
import { Client, ClientType } from '../../../core/models/client/client.model';
import { ClientFilter } from '../../../core/models/client/client-filter.model';
import { clientDisplayName } from '../../../core/utils/client-display-name.util';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { ImportExportService } from '../../admin/import-export/data/import-export.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';

interface ClientListSnapshot {
  rows: Client[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'clients-list';

@Component({
  selector: 'app-client-list',
  imports: [
    RouterLink,
    EmptyStateComponent,
    PreviewDrawerComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsAvatarComponent,
    DsPaginationComponent,
    DsOfflineBannerComponent,
    DsDropdownMenuComponent,
  ],
  templateUrl: './client-list.component.html',
  styleUrl: './client-list.component.scss',
})
export class ClientListComponent implements OnInit, OnDestroy {
  private readonly clientService = inject(ClientService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'client-list';
  protected readonly router = inject(Router);
  private readonly importExportService = inject(ImportExportService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  @ViewChild('filtersRef') private readonly filtersRef?: ElementRef<HTMLElement>;

  protected readonly rows = signal<Client[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  protected readonly filtersOpen = signal(false);
  protected readonly typeFilter = signal<ClientType | ''>('');
  protected readonly actifFilter = signal<'' | 'true' | 'false'>('');
  protected readonly activeFilterCount = computed(() => (this.typeFilter() ? 1 : 0) + (this.actifFilter() ? 1 : 0));

  /** Fixed-length placeholder array for skeleton rows/cards while loading(). */
  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);

  /** No fetch needed — the row already carries every field the preview shows (list response). */
  protected readonly previewOpen = signal(false);
  protected readonly previewClient = signal<Client | null>(null);

  private filter: ClientFilter = { page: 1, per_page: 10 };

  ngOnInit(): void {
    this.load(true);
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(ClientListComponent.SCROLL_KEY, window.scrollY);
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
    this.typeFilter.set(value as ClientType | '');
    this.applyFilters();
  }

  protected onActifFilterChange(value: string): void {
    this.actifFilter.set(value as '' | 'true' | 'false');
    this.applyFilters();
  }

  protected clearFilters(): void {
    this.typeFilter.set('');
    this.actifFilter.set('');
    this.applyFilters();
  }

  private applyFilters(): void {
    this.filter = {
      ...this.filter,
      type: this.typeFilter() || undefined,
      actif: this.actifFilter() === '' ? undefined : this.actifFilter() === 'true',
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

  protected readonly displayName = clientDisplayName;

  protected openClientPreview(client: Client): void {
    this.previewClient.set(client);
    this.previewOpen.set(true);
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  /** Respects the current search/type/actif filter (Bloc 3 — "exporte ce qui est affiché/filtré"). */
  protected onExportExcel(): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.importExportService.exportData('clients', this.filter).subscribe((blob) => {
      downloadBlob(blob, 'clients_export.xlsx');
    });
  }

  protected onExportAll(): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.importExportService.exportData('clients', {}, true).subscribe((blob) => {
      downloadBlob(blob, 'clients_export.xlsx');
    });
  }

  /** Bloc 3 PWA — explicit message rather than a silent failure once a write action is attempted while serving the offline snapshot. */
  private blockIfOffline(): boolean {
    if (this.offlineMode()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.offlineMode();
  }

  protected deleteClient(client: Client): void {
    if (this.blockIfOffline()) {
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
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === client.id,
          key: `clients:${client.id}`,
          message: `${name} supprimé.`,
          delete$: () => svc.delete(client.id),
          onDeleted: () => this.load(),
        });
      });
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.clientService.list(this.filter).subscribe({
      next: (response) => {
        const visible = response.data.filter((r) => !this.undoToast.isPending(`clients:${r.id}`));
        this.rows.set(visible);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<ClientListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(ClientListComponent.SCROLL_KEY);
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
        const snapshot = this.offlineCache.get<ClientListSnapshot>(OFFLINE_CACHE_KEY);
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
