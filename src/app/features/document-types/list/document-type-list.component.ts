import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../../shared';
import { DocumentTypeService } from '../data/document-type.service';
import { DocumentType } from '../../../core/models/document-type/document-type.model';
import { DocumentTypeFilter } from '../../../core/models/document-type/document-type-filter.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';

@Component({
  selector: 'app-document-type-list',
  imports: [LoadErrorComponent, RouterLink, EmptyStateComponent, DsCardComponent, DsBadgeComponent, DsPaginationComponent],
  templateUrl: './document-type-list.component.html',
  styleUrl: './document-type-list.component.scss',
})
export class DocumentTypeListComponent implements OnInit, OnDestroy {
  private readonly documentTypeService = inject(DocumentTypeService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'document-type-list';
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  protected readonly rows = signal<DocumentType[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly search = signal('');
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  /** Fixed-length placeholder array for skeleton rows while loading(). */
  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);

  private filter: DocumentTypeFilter = { page: 1, per_page: 10 };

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
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(DocumentTypeListComponent.SCROLL_KEY, window.scrollY);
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

  protected deleteDocumentType(documentType: DocumentType): void {
    this.confirmDialog
      .confirm({
        title: 'Supprimer le type de document',
        message: `Supprimer le type de document "${documentType.label}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.documentTypeService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === documentType.id,
          key: `document-types:${documentType.id}`,
          message: `${documentType.label} supprimé.`,
          delete$: () => svc.delete(documentType.id),
          onDeleted: () => this.load(),
        });
      });
  }

  protected load(restoreScroll = false): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.documentTypeService.list(this.filter).subscribe({
      next: (response) => {
        const visible = response.data.filter((r) => !this.undoToast.isPending(`document-types:${r.id}`));
        this.rows.set(visible);
        this.meta.set(response.meta);
        this.loading.set(false);
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(DocumentTypeListComponent.SCROLL_KEY);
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
