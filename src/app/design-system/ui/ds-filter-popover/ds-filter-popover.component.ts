import { Component, DestroyRef, ElementRef, HostListener, contentChild, inject, input, output, signal } from '@angular/core';
import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';
import { UnsavedEntry } from '../../../core/unsaved/unsaved-entry';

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
  private readonly unsaved = inject(UnsavedChangesService);
  /** A form in the panel, if it holds one: closing it then asks first. */
  private readonly entry = contentChild(UnsavedEntry);
  private asking = false;

  constructor() {
    // In the capture phase: with something typed, a click beside the panel only asks — it does not also do what it landed on.
    const beside = (event: Event) => {
      const target = event.target as Element;
      if (!this.open() || !this.entry()?.isDirty() || this.elementRef.nativeElement.contains(target) || target.closest('app-confirm-dialog')) return;
      event.preventDefault();
      event.stopPropagation();
      this.requestClose();
    };
    document.addEventListener('click', beside, true);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('click', beside, true));
  }

  readonly icon = input('fas fa-sliders-h');
  readonly label = input('Filtres');
  readonly activeCount = input(0);
  /** Name of an icon-only trigger (empty `label`). */
  readonly ariaLabel = input<string | null>(null);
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
  /** Width of the panel (any CSS length); the default one fits a few filter fields. */
  readonly panelWidth = input<string | null>(null);
  /** `start` opens the panel under the left edge of the button instead of the right one. */
  readonly align = input<'start' | 'end'>('end');
  /** Emits when the panel opens or closes: lets a consumer build heavy content only while it is open. */
  readonly openChange = output<boolean>();

  protected readonly open = signal(false);

  protected toggle(): void {
    if (this.open()) this.requestClose();
    else this.setOpen(true);
  }

  /** Closes the panel (a form inside it that is done or cancelled). */
  close(): void {
    this.setOpen(false);
  }

  private requestClose(): void {
    const entry = this.entry();
    if (!entry?.isDirty()) {
      this.setOpen(false);
      return;
    }
    if (this.asking) return;
    this.asking = true;
    this.unsaved.askDiscard().subscribe((yes) => {
      // Released after the answering click or key has finished travelling, so that it does not ask again.
      setTimeout(() => (this.asking = false));
      if (!yes) return;
      entry.discard();
      this.setOpen(false);
    });
  }

  private setOpen(value: boolean): void {
    if (this.open() === value) return;
    this.open.set(value);
    this.openChange.emit(value);
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    // Answering a question (here or elsewhere) is not a click « beside » the panel.
    if (target instanceof Element && target.closest('app-confirm-dialog')) return;
    if (this.open() && target instanceof Node && !this.elementRef.nativeElement.contains(target)) {
      this.requestClose();
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    // Escape first answers the question on screen.
    if (document.querySelector('.confirm-dialog__panel')) return;
    this.requestClose();
  }
}
