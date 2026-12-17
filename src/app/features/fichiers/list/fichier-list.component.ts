import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { FichierService } from '../data/fichier.service';
import { Fichier, FichierFilter } from '../../../core/models/fichier/fichier.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { formatBytes } from '../../../core/utils/file-size.util';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { fileIcon } from '../../../core/utils/file-icon.util';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsFilterPopoverComponent } from '../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

interface DeleteBlockedUsage {
  demandeCarburantId: number;
  matricule: string;
  role: 'photo_compteur' | 'photo_facture' | 'document';
}

/**
 * "Bibliothèque de fichiers" — global list of every uploaded file (photos de
 * compteur/facture), styled like Liste véhicules: table in a ds-card, toolbar
 * with search/filters/sort, table→stacked-cards collapse at 768px. Row click
 * opens a detail drawer (aperçu, usages, rename, guarded delete).
 */
@Component({
  selector: 'app-fichier-list',
  imports: [LoadErrorComponent, PluralPipe, 
    RouterLink,
    DatePipe,
    ReactiveFormsModule,
    EmptyStateComponent,
    PreviewDrawerComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsPaginationComponent,
    DsFilterPopoverComponent,
  ],
  templateUrl: './fichier-list.component.html',
  styleUrl: './fichier-list.component.scss',
})
export class FichierListComponent implements OnInit, OnDestroy {
  private readonly fichierService = inject(FichierService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly route = inject(ActivatedRoute);
  private static readonly SCROLL_KEY = 'fichier-list';
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  protected readonly rows = signal<Fichier[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly search = signal('');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  protected readonly mimeFilter = signal<'' | 'image' | 'pdf' | 'autre'>('');
  protected readonly orphelinsFilter = signal(false);
  protected readonly activeFilterCount = computed(() => (this.mimeFilter() ? 1 : 0) + (this.orphelinsFilter() ? 1 : 0));

  protected readonly formatBytes = formatBytes;

  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);

  private filter: FichierFilter = { page: 1, per_page: 15 };

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  // Detail drawer state.
  protected readonly previewOpen = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewFichier = signal<Fichier | null>(null);
  protected readonly renaming = signal(false);
  protected readonly renameControl = new FormControl('', { nonNullable: true });
  protected readonly deleteBlockedUsages = signal<DeleteBlockedUsage[] | null>(null);

  // Aperçu image/PDF — blob objet chargé à part des métadonnées (peut être plus
  // lent pour un gros PDF), révoqué à la fermeture pour ne pas fuiter de mémoire.
  protected readonly previewMediaLoading = signal(false);
  protected readonly previewMediaUrl = signal<string | SafeResourceUrl | null>(null);
  private previewMediaObjectUrl: string | null = null;
  protected readonly previewKind = computed<'image' | 'pdf' | null>(() => {
    const mime = this.previewFichier()?.mimeType;
    if (!mime) return null;
    if (mime.startsWith('image/')) return 'image';
    if (mime === 'application/pdf') return 'pdf';
    return null;
  });

  ngOnInit(): void {
    // Deep-link from the dashboard's "Fichiers orphelins à nettoyer" widget (plan Lot 4 §4).
    if (this.route.snapshot.queryParamMap.get('orphelins') === '1') {
      this.orphelinsFilter.set(true);
      this.filter = { ...this.filter, orphelins: true };
    }
    this.load(true);
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(FichierListComponent.SCROLL_KEY, window.scrollY);
    this.revokePreviewMediaUrl();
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

  protected onMimeFilterChange(value: string): void {
    this.mimeFilter.set(value as '' | 'image' | 'pdf' | 'autre');
    this.applyFilters();
  }

  protected onOrphelinsFilterChange(value: boolean): void {
    this.orphelinsFilter.set(value);
    this.applyFilters();
  }

  protected clearFilters(): void {
    this.mimeFilter.set('');
    this.orphelinsFilter.set(false);
    this.applyFilters();
  }

  private applyFilters(): void {
    this.filter = {
      ...this.filter,
      mime_family: this.mimeFilter() || undefined,
      orphelins: this.orphelinsFilter() || undefined,
      page: 1,
    };
    this.load();
  }

  protected readonly fileIcon = fileIcon;

  protected openPreview(fichier: Fichier): void {
    this.previewOpen.set(true);
    this.previewLoading.set(true);
    this.renaming.set(false);
    this.deleteBlockedUsages.set(null);
    this.revokePreviewMediaUrl();
    this.fichierService.get(fichier.id).subscribe((full) => {
      this.previewFichier.set(full);
      this.previewLoading.set(false);
      if (this.previewKind() !== null) {
        this.previewMediaLoading.set(true);
        this.fichierService.fetchBlob(full.id).subscribe({
          next: (blob) => {
            const objectUrl = URL.createObjectURL(blob);
            this.previewMediaObjectUrl = objectUrl;
            this.previewMediaUrl.set(this.previewKind() === 'pdf' ? this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl) : objectUrl);
            this.previewMediaLoading.set(false);
          },
          error: () => this.previewMediaLoading.set(false),
        });
      }
    });
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
    this.previewFichier.set(null);
    this.renaming.set(false);
    this.deleteBlockedUsages.set(null);
    this.revokePreviewMediaUrl();
  }

  private revokePreviewMediaUrl(): void {
    if (this.previewMediaObjectUrl) {
      URL.revokeObjectURL(this.previewMediaObjectUrl);
      this.previewMediaObjectUrl = null;
    }
    this.previewMediaUrl.set(null);
    this.previewMediaLoading.set(false);
  }

  protected startRename(): void {
    const fichier = this.previewFichier();
    if (!fichier) return;
    this.renameControl.setValue(fichier.nomOriginal);
    this.renaming.set(true);
  }

  protected cancelRename(): void {
    this.renaming.set(false);
  }

  protected submitRename(): void {
    const fichier = this.previewFichier();
    const nomOriginal = this.renameControl.value.trim();
    if (!fichier || !nomOriginal) return;
    this.fichierService.rename(fichier.id, nomOriginal).subscribe({
      next: (updated) => {
        this.previewFichier.set(updated);
        this.renaming.set(false);
        this.notifications.success('Fichier renommé.');
        this.load();
      },
      error: () => this.notifications.error('Impossible de renommer ce fichier.'),
    });
  }

  protected downloadFichier(fichier: Fichier): void {
    this.fichierService.fetchBlob(fichier.id).subscribe((blob) => downloadBlob(blob, fichier.nomOriginal));
  }

  /** Deletion — only reachable here, only when 0 usages remain. Suppression différée : la ligne disparaît tout de suite et le DELETE réel ne part qu'après la fenêtre Annuler du toast. */
  protected deleteFichier(fichier: Fichier): void {
    this.confirmDialog
      .confirm({
        title: 'Supprimer le fichier',
        message: `Supprimer "${fichier.nomOriginal}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.closePreview();
        const svc = this.fichierService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === fichier.id,
          key: `fichiers:${fichier.id}`,
          message: `${fichier.nomOriginal} supprimé.`,
          delete$: () => svc.delete(fichier.id),
          onDeleted: () => this.load(),
        });
      });
  }

  protected load(restoreScroll = false): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.fichierService.list(this.filter).subscribe({
      next: (response) => {
        const visible = response.data.filter((r) => !this.undoToast.isPending(`fichiers:${r.id}`));
        this.rows.set(visible);
        this.meta.set(response.meta);
        this.loading.set(false);
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(FichierListComponent.SCROLL_KEY);
          if (savedScrollTop !== null) {
            setTimeout(() => window.scrollTo({ top: savedScrollTop }));
          }
        }
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }
}
