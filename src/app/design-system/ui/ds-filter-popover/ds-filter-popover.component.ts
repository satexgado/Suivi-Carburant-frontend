import { Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';

/**
 * Generic "Filtres" trigger + popover panel — generalizes the hand-rolled
 * "signal filtersOpen + HostListener(document:click) + position:absolute panel" idiom
 * previously duplicated across vehicle-list, fichier-list, historique and
 * activity-log-list (audit finding, step 14 B1). Panel content is projected — the actual
 * filter fields, `activeCount` computation, and the "Réinitialiser les filtres" handler
 * stay owned by each consuming screen (see `.filters__field`/`.filters__clear` in
 * styles/_primitives.scss for the field styling projected content should use).
 */
@Component({
  selector: 'ds-filter-popover',
  standalone: true,
  templateUrl: './ds-filter-popover.component.html',
  styleUrl: './ds-filter-popover.component.scss',
})
export class DsFilterPopoverComponent {
  private readonly elementRef = inject(ElementRef);

  readonly icon = input('fas fa-sliders-h');
  readonly label = input('Filtres');
  readonly activeCount = input(0);
  /**
   * Keeps the panel mounted in the DOM at all times (visibility toggled via a CSS class,
   * not `@if`) instead of destroying/recreating it on every open/close. Needed when the
   * projected content includes a control whose value can be set from OUTSIDE this popover
   * (e.g. a row click elsewhere on the screen) and which contains `@for`-generated
   * `<option>`s: destroying/recreating that control on each toggle re-creates its options
   * in the same pass, and the browser drops a value assigned before matching options exist
   * yet (the activity-log actor filter is the original case this covers).
   */
  readonly keepMounted = input(false);

  protected readonly open = signal(false);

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
