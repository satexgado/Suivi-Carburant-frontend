import { Component, computed, input, output } from '@angular/core';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { FcfaPipe } from '../../../shared/pipes/fcfa.pipe';
import { InfiniteScrollDirective } from '../../../shared/directives/infinite-scroll.directive';
import { FinanceLine, FinanceSortField } from '../../../core/models/finances/finances.model';

const FR = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/**
 * « Demandes » of the Finances page: the validated and pending demandes of the period, newest first by default, sortable by
 * date or amount, with the totals of the whole selection in the footer. The list grows by itself as the reader nears its end
 * (infinite scroll): the sentinel under the table asks the page for the next page, which appends it.
 */
@Component({
  selector: 'app-finances-table',
  imports: [DsBadgeComponent, EmptyStateComponent, FcfaPipe, InfiniteScrollDirective],
  templateUrl: './finances-table.component.html',
  styleUrl: './finances-table.component.scss',
})
export class FinancesTableComponent {
  readonly lines = input.required<FinanceLine[]>();
  /** Totals of the whole filtered period (not only the lines loaded so far); null until known. */
  readonly totals = input<{ count: number; montant: number; litres: number } | null>(null);
  readonly loading = input(false);
  readonly hasMore = input(false);
  /** The last page could not be loaded: the list stops asking (no retry loop) and offers « Réessayer ». */
  readonly failed = input(false);
  readonly sortField = input<FinanceSortField>('date');
  readonly sortDirection = input<'asc' | 'desc'>('desc');
  /** An amount above it is written in red (Settings → plafond). */
  readonly plafond = input(0);

  readonly sortChange = output<FinanceSortField>();
  /** The sentinel under the table came into view: append the next page. */
  readonly loadMore = output<void>();
  readonly retry = output<void>();
  readonly clearFilters = output<void>();
  /** The term typed in the search box (named in the « no result » message). */
  readonly searchTerm = input('');
  /** The closest plate / name when the search found nothing. */
  readonly suggestion = input<{ label: string; search: string } | null>(null);
  /** The reader accepted the suggestion: the page applies it as the search. */
  readonly applySuggestion = output<string>();

  protected readonly skeleton = Array.from({ length: 8 }, (_, i) => i);
  protected readonly thisYear = new Date().getFullYear();

  protected readonly rows = computed(() =>
    this.lines().map((line) => {
      const [year, month, day] = line.date.split('-');

      return {
        line,
        // dd/mm, with the year once it is not the current one (the history spans several).
        date: `${day}/${month}${Number(year) === this.thisYear ? '' : `/${year.slice(2)}`}`,
        place: [line.region, line.site].filter(Boolean).join(' · ') || '—',
        litres: FR.format(line.litres),
        prix: line.prixLitre === null ? '—' : String(Math.round(line.prixLitre * 100) / 100).replace('.', ','),
        over: this.plafond() > 0 && line.montant > this.plafond(),
        validated: line.statut === 'validé',
      };
    }),
  );

  protected readonly totalLitres = computed(() => (this.totals() ? `${FR.format(this.totals()!.litres)} L` : ''));

  protected icon(field: FinanceSortField): string {
    return this.sortField() === field ? (this.sortDirection() === 'desc' ? 'fas fa-arrow-down' : 'fas fa-arrow-up') : 'fas fa-sort';
  }

  protected ariaSort(field: FinanceSortField): 'ascending' | 'descending' | 'none' {
    return this.sortField() === field ? (this.sortDirection() === 'desc' ? 'descending' : 'ascending') : 'none';
  }
}
