import { DatePipe } from '@angular/common';
import { Component, OnChanges, SimpleChanges, computed, inject, input, output, signal } from '@angular/core';
import { DataTableComponent, TableColumn } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { REPORT_COLUMNS_BY_ENTITY, ReportEntity, ReportScope, ReportTableRow } from '../../../core/models/reporting/reporting.model';
import { ReportTableService } from '../data/report-table.service';
import { StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { typeCarburantLabel } from '../../../core/models/vehicle/vehicle.model';

const STATUT_DEMANDE_LABELS: Record<StatutDemande, { label: string; variant: DsBadgeVariant }> = {
  [StatutDemande.EnAttente]: { label: 'En attente', variant: 'neutral' },
  [StatutDemande.Valide]: { label: 'Validée', variant: 'success' },
  [StatutDemande.Rejete]: { label: 'Rejetée', variant: 'danger' },
};

export interface ReportTableConfig {
  entity: ReportEntity;
  columns: string[];
  filters: Record<string, unknown>;
  /** The report's scope the table follows (null: the entity's own list filters) — an export of this table must carry it too. */
  scope: ReportScope | null;
}

/**
 * Bloc-2 tabular report — column picker + <app-data-table>. With a `scope` (the metric and filters of the chart above) it lists
 * exactly the rows that chart adds up; without, the entity's list-screen filters.
 */
@Component({
  selector: 'app-report-table',
  imports: [DsCardComponent, DsBadgeComponent, DataTableComponent],
  templateUrl: './report-table.component.html',
  styleUrl: './report-table.component.scss',
  providers: [DatePipe],
})
export class ReportTableComponent implements OnChanges {
  private readonly tableService = inject(ReportTableService);
  private readonly datePipe = inject(DatePipe);

  readonly entity = input.required<ReportEntity>();
  readonly filters = input<Record<string, unknown>>({});
  readonly scope = input<ReportScope | null>(null);
  readonly initialColumns = input<string[] | null>(null);
  /** What the table is about when it is not the whole report (several series: the first one) — shown under the title. */
  readonly caption = input<string | null>(null);

  readonly configChange = output<ReportTableConfig>();

  protected readonly availableColumns = computed(() => REPORT_COLUMNS_BY_ENTITY[this.entity()] ?? []);
  protected readonly selectedColumns = signal<string[]>([]);
  protected readonly rows = signal<ReportTableRow[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly pickerOpen = signal(false);

  protected readonly columns = computed<TableColumn<ReportTableRow>[]>(() =>
    this.selectedColumns().map((key) => ({
      key,
      label: this.availableColumns().find((c) => c.key === key)?.label ?? key,
      value: (row: ReportTableRow) => this.formatCell(row[key], key),
      badge: this.entity() === 'demandes-carburant' && key === 'statut' ? (row: ReportTableRow) => this.statutBadge(row[key]) : undefined,
      mono: key === 'matricule' || key === 'immatriculation',
    }))
  );

  private page = 1;
  /** Only the answer of the latest request is shown: a slow earlier one must not overwrite a newer page or scope. */
  private requestId = 0;

  ngOnChanges(changes: SimpleChanges): void {
    // The columns follow the report the table belongs to: a new report (or another entity) starts from its own columns, never from the
    // previous one's; the user's own choices only last as long as the same report stays on screen.
    if (this.selectedColumns().length === 0 || changes['entity'] || changes['initialColumns']) {
      this.selectedColumns.set(this.validColumns(this.initialColumns()) ?? this.availableColumns().slice(0, 4).map((c) => c.key));
    }
    this.page = 1;
    this.load();
  }

  protected togglePicker(): void {
    this.pickerOpen.set(!this.pickerOpen());
  }

  protected isSelected(key: string): boolean {
    return this.selectedColumns().includes(key);
  }

  protected toggleColumn(key: string): void {
    const current = this.selectedColumns();
    const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    if (next.length === 0) {
      return;
    }
    this.selectedColumns.set(next);
    this.page = 1;
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected retry(): void {
    this.load();
  }

  private validColumns(keys: string[] | null): string[] | null {
    const known = this.availableColumns().map((c) => c.key);
    const valid = (keys ?? []).filter((key) => known.includes(key));
    return valid.length > 0 ? valid : null;
  }

  private load(): void {
    const columns = this.selectedColumns();
    if (columns.length === 0) {
      return;
    }
    const request = ++this.requestId;
    this.loading.set(true);
    this.failed.set(false);
    // The table's configuration is known as soon as its columns are: a report saved or exported before the rows arrive (or when
    // they fail to) must still carry them.
    this.configChange.emit({ entity: this.entity(), columns, filters: this.filters(), scope: this.scope() });
    // A failure is toasted once by the global error interceptor; the card only keeps an inline way to try again.
    this.tableService.fetch({ entity: this.entity(), columns, filters: this.filters(), scope: this.scope(), page: this.page }).subscribe({
      next: (result) => {
        if (request !== this.requestId) {
          return;
        }
        this.rows.set(result.data);
        this.meta.set(result.meta);
        this.loading.set(false);
      },
      error: () => {
        if (request !== this.requestId) {
          return;
        }
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  /** Same STATUT_DEMANDE_LABELS mapping resolveLabels() uses for chart labels (statistics-page.component.ts) — keeps the statut column consistent everywhere it appears. */
  private statutBadge(value: unknown): { label: string; variant: DsBadgeVariant } | null {
    if (value === null || value === undefined) {
      return null;
    }
    const meta = STATUT_DEMANDE_LABELS[value as StatutDemande];
    return meta ? { ...meta } : { label: String(value), variant: 'neutral' };
  }

  /** Translates raw backend enum columns (e.g. statut) into their French display label — this generic table has no other way to know these values are enum keys. */
  private formatCell(value: unknown, key: string): string {
    if (value === null || value === undefined) {
      return '—';
    }
    if (key === 'type_carburant') {
      return typeCarburantLabel(String(value));
    }
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      return this.datePipe.transform(value, 'd MMM y') ?? String(value);
    }
    return String(value);
  }
}
