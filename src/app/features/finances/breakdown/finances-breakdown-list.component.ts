import { Component, computed, input, output } from '@angular/core';
import { FinanceGroup } from '../../../core/models/finances/finances.model';

const FR = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/**
 * Rows of a breakdown of the validated spend (name, amount, share, bar, « N pleins · X L »). Shown both as the card's top 3 and
 * as the full numbered list of the drawer. A click selects the row — the page then filters on it — and the row already
 * applied is highlighted (a second click removes the filter).
 */
@Component({
  selector: 'app-finances-breakdown-list',
  templateUrl: './finances-breakdown-list.component.html',
  styleUrl: './finances-breakdown-list.component.scss',
})
export class FinancesBreakdownListComponent {
  readonly groups = input.required<FinanceGroup[]>();
  /** Which row is the page currently filtered on. */
  readonly isActive = input<(group: FinanceGroup) => boolean>(() => false);
  /** Rank in front of the name (the drawer). */
  readonly numbered = input(false);
  /** Plates are set in the monospace face. */
  readonly mono = input(false);

  readonly selected = output<FinanceGroup>();

  protected readonly rows = computed(() =>
    this.groups().map((group, index) => ({
      group,
      rank: index + 1,
      active: this.isActive()(group),
      amount: `${FR.format(group.montant)} FCFA`,
      share: `${Math.round(group.pct)} %`,
      width: `${Math.min(100, Math.max(0, group.pct)).toFixed(1)}%`,
      sub: `${group.pleins} plein${group.pleins > 1 ? 's' : ''} · ${FR.format(group.litres)} L`,
    })),
  );
}
