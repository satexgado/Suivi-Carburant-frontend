import { Component, ElementRef, HostListener, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { matchesSearch } from '../../../core/utils/normalize-for-search.util';

export type MultiSelectValue = string | number;

export interface MultiSelectOption {
  value: MultiSelectValue;
  label: string;
  /** Short muted text on the right of the row (« 12 demandes »). */
  hint?: string;
  disabled?: boolean;
}

let nextInstanceId = 0;

/**
 * Several choices among a short, known list — the multi-select counterpart of the native <select> (same `.field` / `.select` look),
 * and a form control: it binds to a `FormControl<(string | number)[]>` through `formControlName` / `ngModel`.
 *
 * The trigger shows the selection as a summary (« 3 statuts sélectionnés ») or as removable chips; the panel keeps open while
 * ticking, with an optional search box, « Tout sélectionner / Effacer » and a counter. For one choice among many or remote
 * options use ds-searchable-select; for a filter in a toolbar use ds-filter-pill.
 */
@Component({
  selector: 'ds-multi-select',
  standalone: true,
  templateUrl: './ds-multi-select.component.html',
  styleUrl: './ds-multi-select.component.scss',
  // The id would otherwise land on the host as well as on the control (two elements, one id).
  host: { '[attr.id]': 'null' },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: DsMultiSelectComponent, multi: true }],
})
export class DsMultiSelectComponent implements ControlValueAccessor {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private readonly id = nextInstanceId++;

  readonly label = input<string>();
  readonly placeholder = input('Choisir…');
  readonly options = input.required<MultiSelectOption[]>();
  readonly required = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly ariaLabel = input<string>();
  /** `summary`: « 3 sélectionnés » in the trigger; `chips`: one removable chip per choice. */
  readonly display = input<'summary' | 'chips'>('summary');
  /** Plural noun for the summary (« statuts » → « 3 statuts sélectionnés »). */
  readonly noun = input('');
  /** The search box: always, never, or from 8 options up. */
  readonly searchable = input<boolean | 'auto'>('auto');
  readonly maxSelected = input<number | null>(null);
  /** « Tout sélectionner » / « Effacer » and the counter in the panel's foot. */
  readonly showActions = input(true);
  /** Chips shown before « +N ». */
  readonly maxChips = input(3);

  protected readonly labelId = `ds-multi-select-label-${this.id}`;
  protected readonly listboxId = `ds-multi-select-list-${this.id}`;
  protected readonly errorId = `ds-multi-select-error-${this.id}`;

  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly highlighted = signal(-1);
  protected readonly selected = signal<readonly MultiSelectValue[]>([]);
  protected readonly cvaDisabled = signal(false);

  private readonly trigger = viewChild<ElementRef<HTMLElement>>('trigger');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  private onChangeFn: (value: MultiSelectValue[]) => void = () => {};
  private onTouchedFn: () => void = () => {};

  protected readonly selectedOptions = computed(() => this.options().filter((o) => this.selected().includes(o.value)));
  protected readonly showSearch = computed(() => (this.searchable() === 'auto' ? this.options().length >= 8 : this.searchable()));
  protected readonly filteredOptions = computed(() => {
    const query = this.query().trim();
    return query === '' ? this.options() : this.options().filter((o) => matchesSearch(o.label, query));
  });
  protected readonly atMax = computed(() => this.maxSelected() !== null && this.selected().length >= (this.maxSelected() as number));

  protected readonly summaryText = computed(() => {
    const chosen = this.selectedOptions();
    if (chosen.length === 0) {
      return this.placeholder();
    }
    if (chosen.length === 1) {
      return chosen[0].label;
    }
    return `${chosen.length} ${this.noun() ? `${this.noun()} ` : ''}sélectionnés`;
  });
  protected readonly visibleChips = computed(() => this.selectedOptions().slice(0, this.maxChips()));
  protected readonly hiddenChips = computed(() => Math.max(0, this.selectedOptions().length - this.maxChips()));

  /** What « Tout sélectionner » would add: the listed choices that can be ticked, within the maximum. */
  protected readonly addable = computed(() => {
    const room = this.maxSelected() === null ? Infinity : (this.maxSelected() as number) - this.selected().length;
    return this.filteredOptions()
      .filter((o) => !o.disabled && !this.selected().includes(o.value))
      .slice(0, Math.max(0, room));
  });

  protected optionId(index: number): string {
    return `${this.listboxId}-opt-${index}`;
  }

  protected highlightedId(): string | null {
    return this.open() && this.highlighted() >= 0 ? this.optionId(this.highlighted()) : null;
  }

  protected isSelected(option: MultiSelectOption): boolean {
    return this.selected().includes(option.value);
  }

  /** A choice that cannot be ticked: disabled, or the maximum is reached (a selected one can always be unticked). */
  protected isBlocked(option: MultiSelectOption): boolean {
    return !!option.disabled || (this.atMax() && !this.isSelected(option));
  }

  protected toggleOpen(): void {
    if (this.cvaDisabled()) {
      return;
    }
    this.open() ? this.close(false) : this.openPanel();
  }

  protected openPanel(): void {
    if (this.cvaDisabled() || this.open()) {
      return;
    }
    this.query.set('');
    this.open.set(true);
    this.highlighted.set(this.firstEnabledFrom(0, 1));
    if (this.showSearch()) {
      // The box does not exist until the panel is drawn.
      afterNextRender(() => this.searchInput()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  protected close(refocus: boolean): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    this.highlighted.set(-1);
    this.onTouchedFn();
    if (refocus) {
      this.trigger()?.nativeElement.focus();
    }
  }

  protected toggle(option: MultiSelectOption): void {
    if (this.cvaDisabled() || this.isBlocked(option)) {
      return;
    }
    this.commit(this.isSelected(option) ? this.selected().filter((v) => v !== option.value) : [...this.selected(), option.value]);
  }

  protected remove(option: MultiSelectOption, event: Event): void {
    event.stopPropagation();
    if (!this.cvaDisabled()) {
      this.commit(this.selected().filter((v) => v !== option.value));
    }
  }

  protected selectAll(): void {
    this.commit([...this.selected(), ...this.addable().map((o) => o.value)]);
  }

  protected clear(): void {
    this.commit([]);
  }

  protected onSearch(value: string): void {
    this.query.set(value);
    this.highlighted.set(this.firstEnabledFrom(0, 1));
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.cvaDisabled()) {
      return;
    }
    const target = event.target as HTMLElement;
    const inSearch = target === this.searchInput()?.nativeElement;

    if (!this.open()) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key) && !inSearch) {
        event.preventDefault();
        this.openPanel();
      } else if (event.key === 'Backspace' && this.display() === 'chips' && this.selectedOptions().length > 0) {
        event.preventDefault();
        this.remove(this.selectedOptions()[this.selectedOptions().length - 1], event);
      }
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.move(-1);
        break;
      case 'Home':
        if (!inSearch) {
          event.preventDefault();
          this.highlighted.set(this.firstEnabledFrom(0, 1));
          this.reveal();
        }
        break;
      case 'End':
        if (!inSearch) {
          event.preventDefault();
          this.highlighted.set(this.firstEnabledFrom(this.filteredOptions().length - 1, -1));
          this.reveal();
        }
        break;
      case 'Enter':
        event.preventDefault();
        this.toggleHighlighted();
        break;
      case ' ':
        // In the search box a space is part of the text.
        if (!inSearch) {
          event.preventDefault();
          this.toggleHighlighted();
        }
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        break;
      case 'Tab':
        this.close(false);
        break;
    }
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (this.open() && target instanceof Node && !this.elementRef.nativeElement.contains(target)) {
      this.close(false);
    }
  }

  // ---- ControlValueAccessor ----

  writeValue(value: MultiSelectValue[] | null): void {
    this.selected.set(Array.isArray(value) ? value : []);
  }

  registerOnChange(fn: (value: MultiSelectValue[]) => void): void {
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
    if (isDisabled) {
      this.open.set(false);
    }
  }

  // ---- internals ----

  /** The value is emitted in the options' order (stable, whatever the order of the clicks); a value unknown to the options is kept. */
  private commit(next: readonly MultiSelectValue[]): void {
    const wanted = new Set(next);
    const known = new Set(this.options().map((o) => o.value));
    const ordered = [...this.options().filter((o) => wanted.has(o.value)).map((o) => o.value), ...next.filter((v) => !known.has(v))];

    this.selected.set(ordered);
    this.onChangeFn([...ordered]);
  }

  private toggleHighlighted(): void {
    const option = this.filteredOptions()[this.highlighted()];
    if (option) {
      this.toggle(option);
    }
  }

  private move(step: 1 | -1): void {
    const count = this.filteredOptions().length;
    if (count === 0) {
      return;
    }
    const from = this.highlighted() < 0 ? (step === 1 ? 0 : count - 1) : this.highlighted() + step;
    // Disabled rows are stepped over; at either end the highlight stays where it is.
    const next = this.firstEnabledFrom(Math.min(Math.max(from, 0), count - 1), step);
    if (next >= 0) {
      this.highlighted.set(next);
      this.reveal();
    }
  }

  /** The first choice that can be ticked, starting at `from` and going in `step` direction (−1 when none). */
  private firstEnabledFrom(from: number, step: 1 | -1): number {
    const options = this.filteredOptions();
    for (let i = from; i >= 0 && i < options.length; i += step) {
      if (!this.isBlocked(options[i])) {
        return i;
      }
    }
    return -1;
  }

  /** Brings the highlighted row into view of the panel's own scroll. */
  private reveal(): void {
    const id = this.highlightedId();
    queueMicrotask(() => {
      const row = id ? (this.elementRef.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`) : null;
      row?.scrollIntoView?.({ block: 'nearest' });
    });
  }
}
