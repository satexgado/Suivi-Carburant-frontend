import { Component, computed, input, output } from '@angular/core';
import { PaginationMeta } from '../../../core/models/common/pagination.model';

/** Numbered pagination (1 2 3 … + prev/next) with a "from–to sur total" summary — shared across every list screen. */
@Component({
  selector: 'ds-pagination',
  standalone: true,
  templateUrl: './ds-pagination.component.html',
  styleUrl: './ds-pagination.component.scss',
})
export class DsPaginationComponent {
  readonly meta = input.required<PaginationMeta>();
  /** e.g. "clients", "véhicules" — used in the "1–10 sur 128 clients" summary. */
  readonly itemLabel = input('résultats');

  readonly pageChange = output<number>();

  /** Small page-number window centered on the current page (max 5 entries). */
  protected readonly pages = computed(() => {
    const { current_page: current, last_page: last } = this.meta();
    const windowSize = 5;
    let start = Math.max(1, current - Math.floor(windowSize / 2));
    const end = Math.min(last, start + windowSize - 1);
    start = Math.max(1, end - windowSize + 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  protected goTo(page: number): void {
    const m = this.meta();
    if (page < 1 || page > m.last_page || page === m.current_page) {
      return;
    }
    this.pageChange.emit(page);
  }
}
