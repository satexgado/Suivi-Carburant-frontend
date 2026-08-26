import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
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
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { DsFilterPopoverComponent } from '../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';

interface ChauffeurListSnapshot {
  rows: Chauffeur[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'chauffeurs-list';

@Component({
  selector: 'app-chauffeur-list',
  imports: [
    RouterLink,
    EmptyStateComponent,
    PreviewDrawerComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsPaginationComponent,
    DsOfflineBannerComponent,
    DsFilterPopoverComponent,
  ],
  templateUrl: './chauffeur-list.component.html',
  styleUrl: './chauffeur-list.component.scss',
})
export class ChauffeurListComponent implements OnInit, OnDestroy {
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly siteService = inject(SiteService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'chauffeur-list';
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<Chauffeur[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');

  /** '' = tous, 'true'/'false' as a select value string, converted to a real boolean|undefined in applyFilters(). */
  protected readonly actifFilter = signal<string>('');
  protected readonly siteFilter = signal<string>('');
  protected readonly activeFilterCount = computed(() => (this.actifFilter() ? 1 : 0) + (this.siteFilter() ? 1 : 0));
  protected readonly sites = signal<AdminSite[]>([]);

  /** Fixed-length placeholder array for skeleton rows while loading(). */
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  /** No fetch needed — the row already carries every field the preview shows (list response). */
  protected readonly previewOpen = signal(false);
  protected readonly previewChauffeur = signal<Chauffeur | null>(null);

  private filter: ChauffeurFilter = { page: 1, per_page: 20 };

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
    this.siteService.list().subscribe((sites) => this.sites.set(sites));
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(ChauffeurListComponent.SCROLL_KEY, window.scrollY);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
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

  protected openChauffeurPreview(chauffeur: Chauffeur): void {
    this.previewChauffeur.set(chauffeur);
    this.previewOpen.set(true);
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  /** Quick activate/deactivate toggle — bypasses the full edit form (same pattern as vehicle-list.component.ts). */
  protected toggleActif(chauffeur: Chauffeur): void {
    const nextActif = !chauffeur.actif;
    const verb = nextActif ? 'réactiver' : 'désactiver';
    this.confirmDialog
      .confirm({ title: 'Confirmer', message: `Voulez-vous ${verb} le chauffeur "${chauffeur.nom}" ?` })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.chauffeurService.updateActif(chauffeur.id, nextActif).subscribe((updated) => {
          this.rows.update((rows) => rows.map((r) => (r.id === updated.id ? updated : r)));
          this.notifications.success(nextActif ? 'Chauffeur réactivé.' : 'Chauffeur désactivé.');
        });
      });
  }

  protected deleteChauffeur(chauffeur: Chauffeur): void {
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
          onError: (err) => this.notifications.error((err as { error?: { message?: string } })?.error?.message ?? 'La suppression a échoué.'),
        });
      });
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.chauffeurService.list(this.filter).subscribe({
      next: (chauffeurs) => {
        const rows = chauffeurs.data.filter((r) => !this.undoToast.isPending(`chauffeurs:${r.id}`));
        this.rows.set(rows);
        this.meta.set(chauffeurs.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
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
        if (!isNetworkFailure(err)) {
          return;
        }
        const snapshot = this.offlineCache.get<ChauffeurListSnapshot>(OFFLINE_CACHE_KEY);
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
