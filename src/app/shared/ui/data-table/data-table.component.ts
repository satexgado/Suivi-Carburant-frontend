import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, contentChild, input, output } from '@angular/core';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';

export interface TableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  /** Custom formatter; defaults to reading `row[key]` as a string. */
  value?: (row: T) => string;
  /** Renders a `ds-badge` instead of plain text — same variant vocabulary as elsewhere. */
  badge?: (row: T) => { label: string; variant: DsBadgeVariant } | null;
  /** Identifier columns (référence, immatriculation, VIN…) render in monospace, same convention as every dedicated list/detail screen. */
  mono?: boolean;
}

export interface SortChange {
  sort: string;
  direction: 'asc' | 'desc';
}

/**
 * Generic paginated/sortable table. Row actions are projected via an
 * `#actions` template (`let-row`) so this component stays feature-agnostic —
 * see document-type-list for a usage example.
 */
@Component({
  selector: 'app-data-table',
  imports: [NgTemplateOutlet, DsBadgeComponent, DsPaginationComponent],
  templateUrl: './data-table.component.html',
  styleUrl: './data-table.component.scss',
})
export class DataTableComponent<T extends { id: number | string }> {
  readonly columns = input.required<TableColumn<T>[]>();
  readonly rows = input<T[]>([]);
  readonly meta = input<PaginationMeta | null>(null);
  readonly loading = input(false);
  readonly sort = input<string | null>(null);
  readonly direction = input<'asc' | 'desc'>('asc');

  readonly pageChange = output<number>();
  readonly sortChange = output<SortChange>();

  readonly actionsTemplate = contentChild<TemplateRef<{ $implicit: T }>>('actions');

  protected cellValue(row: T, column: TableColumn<T>): string {
    if (column.value) {
      return column.value(row);
    }
    const value = (row as Record<string, unknown>)[column.key];
    return value === null || value === undefined ? '' : String(value);
  }

  protected onSort(column: TableColumn<T>): void {
    if (!column.sortable) {
      return;
    }
    const nextDirection = this.sort() === column.key && this.direction() === 'asc' ? 'desc' : 'asc';
    this.sortChange.emit({ sort: column.key, direction: nextDirection });
  }

  protected onPageChange(page: number): void {
    this.pageChange.emit(page);
  }
}
