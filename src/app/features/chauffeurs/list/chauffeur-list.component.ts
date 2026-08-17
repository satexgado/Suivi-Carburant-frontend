import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../../shared';
import { ChauffeurService } from '../data/chauffeur.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { ChauffeurFilter } from '../../../core/models/chauffeur/chauffeur-filter.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';

interface ChauffeurListSnapshot {
  rows: Chauffeur[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'chauffeurs-list';

@Component({
  selector: 'app-chauffeur-list',
  imports: [RouterLink, EmptyStateComponent, DsCardComponent, DsBadgeComponent, DsPaginationComponent, DsOfflineBannerComponent],
  templateUrl: './chauffeur-list.component.html',
  styleUrl: './chauffeur-list.component.scss',
})
export class ChauffeurListComponent implements OnInit {
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<Chauffeur[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');

  private filter: ChauffeurFilter = { page: 1, per_page: 20 };

  ngOnInit(): void {
    this.load();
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

  protected deleteChauffeur(chauffeur: Chauffeur): void {
    this.confirmDialog
      .confirm({
        title: 'Supprimer le chauffeur',
        message: `Supprimer le chauffeur "${chauffeur.nom}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.chauffeurService.delete(chauffeur.id).subscribe({
          next: () => {
            this.notifications.success(`${chauffeur.nom} supprimé.`);
            this.load();
          },
          error: () => this.notifications.error("Impossible de supprimer ce chauffeur."),
        });
      });
  }

  private load(): void {
    this.loading.set(true);
    this.chauffeurService.list(this.filter).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<ChauffeurListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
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
