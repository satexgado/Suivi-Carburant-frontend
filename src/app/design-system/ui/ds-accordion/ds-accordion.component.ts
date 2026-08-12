import { Component, OnInit, input, signal } from '@angular/core';

export type DsAccordionVariant = 'card' | 'minimal' | 'filled' | 'accent';

let nextAccordionId = 0;

/**
 * Collapsible group header + projected body — for keeping long grouped lists (report
 * categories, dashboard widget groups) scannable as they grow. Each instance toggles
 * independently rather than closing its siblings — better suited to "scan several
 * categories at once" than the classic single-open accordion.
 */
@Component({
  selector: 'ds-accordion',
  standalone: true,
  templateUrl: './ds-accordion.component.html',
  styleUrl: './ds-accordion.component.scss',
  host: {
    '[class]': '"ds-accordion ds-accordion--" + variant()',
    '[class.ds-accordion--open]': 'open()',
  },
})
export class DsAccordionComponent implements OnInit {
  protected readonly panelId = `ds-accordion-panel-${nextAccordionId++}`;

  readonly label = input.required<string>();
  /** Shown as a small count badge next to the label when set (e.g. number of items in the group). */
  readonly count = input<number | null>(null);
  readonly variant = input<DsAccordionVariant>('card');
  /** Read once on init — this is an uncontrolled component, later input changes don't reopen/reclose it. */
  readonly defaultOpen = input(false);

  protected readonly open = signal(false);

  ngOnInit(): void {
    this.open.set(this.defaultOpen());
  }

  protected toggle(): void {
    this.open.update((v) => !v);
  }
}
