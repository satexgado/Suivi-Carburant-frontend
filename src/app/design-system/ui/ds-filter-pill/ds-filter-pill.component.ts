import { Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';

/**
 * One filter as a pill — « Statut : En attente, Validée ⌄ » — opening a panel whose content is projected
 * (checkboxes, a list of choices, date fields…). The pill is tinted as soon as it carries a value, so the
 * active filters read at a glance without a separate row of chips. Same open/close mechanics as
 * ds-dropdown-menu / ds-filter-popover (click outside or Escape closes); the consuming screen owns the
 * values and the text shown in `value`.
 */
@Component({
  selector: 'ds-filter-pill',
  standalone: true,
  templateUrl: './ds-filter-pill.component.html',
  styleUrl: './ds-filter-pill.component.scss',
})
export class DsFilterPillComponent {
  private readonly elementRef = inject(ElementRef);

  readonly label = input.required<string>();
  /** What is currently selected, in words ("septembre 2026"); empty = no filter, the pill stays neutral. */
  readonly value = input('');
  /** Tinted even without a `value` — for a pill whose label itself carries the choice (« Avec anomalie »). */
  readonly active = input(false);
  readonly align = input<'start' | 'end'>('start');

  protected readonly open = signal(false);

  /** Public so a panel's own "choose" handler can close it (a single-choice list closes on pick). */
  close(): void {
    this.open.set(false);
  }

  protected toggle(): void {
    this.open.update((v) => !v);
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (this.open() && target instanceof Node && !this.elementRef.nativeElement.contains(target)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}
