import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { TitulaireService } from '../../vehicles/data/titulaire.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Titulaire, TitulaireFilter, TitulaireType } from '../../../core/models/titulaire/titulaire.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { Permission } from '../../../core/models/auth/permission.enum';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';
import { ImportExportService } from '../../admin/import-export/data/import-export.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';

@Component({
  selector: 'app-titulaires-list',
  imports: [RouterLink, EmptyStateComponent, PreviewDrawerComponent, DsCardComponent, DsBadgeComponent, DsAvatarComponent, DsPaginationComponent],
  templateUrl: './titulaires-list.component.html',
  styleUrl: './titulaires-list.component.scss',
})
export class TitulairesListComponent implements OnInit, OnDestroy {
  private readonly titulaireService = inject(TitulaireService);
  private readonly importExportService = inject(ImportExportService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private static readonly SCROLL_KEY = 'titulaires-list';
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;
  protected readonly TitulaireType = TitulaireType;

  @ViewChild('filtersRef') private readonly filtersRef?: ElementRef<HTMLElement>;

  protected readonly rows = signal<Titulaire[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  protected readonly filtersOpen = signal(false);
  protected readonly typeFilter = signal<TitulaireType | ''>('');
  protected readonly activeFilterCount = computed(() => (this.typeFilter() ? 1 : 0));

  /** Fixed-length placeholder array for skeleton rows/cards while loading(). */
  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);

  /** No fetch needed — the row already carries every field the preview shows (list response). */
  protected readonly previewOpen = signal(false);
  protected readonly previewTitulaire = signal<Titulaire | null>(null);

  private filter: TitulaireFilter = { page: 1, per_page: 10 };

  ngOnInit(): void {
    this.load(true);
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(TitulairesListComponent.SCROLL_KEY, window.scrollY);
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

  protected openTitulairePreview(titulaire: Titulaire): void {
    this.previewTitulaire.set(titulaire);
    this.previewOpen.set(true);
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  protected onTypeFilterChange(value: string): void {
    this.typeFilter.set(value as TitulaireType | '');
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

  protected deleteTitulaire(titulaire: Titulaire): void {
    this.confirmDialog
      .confirm({
        title: 'Supprimer le titulaire',
        message: `Supprimer « ${titulaire.displayName} » ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.titulaireService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === titulaire.id,
          key: `titulaires:${titulaire.id}`,
          message: 'Titulaire supprimé.',
          delete$: () => svc.delete(titulaire.id),
          onDeleted: () => this.load(),
        });
      });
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
    this.importExportService.exportData('titulaires', this.filter).subscribe((blob) => {
      downloadBlob(blob, 'titulaires_export.xlsx');
    });
  }

  protected onExportAll(): void {
    this.importExportService.exportData('titulaires', {}, true).subscribe((blob) => {
      downloadBlob(blob, 'titulaires_export.xlsx');
    });
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.titulaireService.list(this.filter).subscribe({
      next: (response) => {
        const visible = response.data.filter((r) => !this.undoToast.isPending(`titulaires:${r.id}`));
        this.rows.set(visible);
        this.meta.set(response.meta);
        this.loading.set(false);
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(TitulairesListComponent.SCROLL_KEY);
          if (savedScrollTop !== null) {
            setTimeout(() => window.scrollTo({ top: savedScrollTop }));
          }
        }
      },
      error: () => this.loading.set(false),
    });
  }
}
