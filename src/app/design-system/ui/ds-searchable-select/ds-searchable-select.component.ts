import { Component, ElementRef, HostListener, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Observable, Subject, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { matchesSearch, normalizeForSearch, searchRank } from '../../../core/utils/normalize-for-search.util';
import { closestMatch } from '../../../core/utils/levenshtein.util';

export interface SearchableSelectOption {
  id: number | string;
  label: string;
  /** Short muted text shown after the label (e.g. « 12 fois · dernier 03/10 »). */
  hint?: string;
  /** Extra words a typed query also matches without showing them (e.g. an article code). `options` mode only. */
  keywords?: string;
}

export interface SearchableSelectSuggestions {
  recents: SearchableSelectOption[];
  frequents: SearchableSelectOption[];
  /** Team-wide fallback (recently created by anyone) — only populated by the backend when
   * the current user has no personal récents/fréquents yet (fresh account). Rendered under
   * a distinct "Récents dans l'équipe" label so it's never confused with the user's own
   * suggestions (smart-defaults scoping audit). Optional for backward compatibility with
   * any caller not yet returning it. */
  teamRecents?: SearchableSelectOption[];
  /**
   * The most probable picks given something the form already knows (e.g. the chauffeurs who already drove the chosen
   * vehicle), shown FIRST under their own heading. The same options are dropped from the other sections so nothing
   * is listed twice. Optional: callers that know no context simply leave it out.
   */
  contextual?: { label: string; options: SearchableSelectOption[] };
}

const MIN_QUERY_LENGTH = 2;
const ALL_PAGE_SIZE = 100;
const ALL_SCROLL_THRESHOLD_PX = 48;

let nextInstanceId = 0;

/**
 * Combobox with text search, replacing native <select> for potentially long/growing
 * option lists — same visual language as .input/.select (styles/_primitives.scss),
 * but implements ControlValueAccessor so it drops into formControlName exactly like
 * the native <select> it replaces (Bloc 2 requirement: no change in emitted value shape,
 * still the raw id — never an object — so consuming forms/APIs are untouched).
 *
 * Two independent modes, chosen by which input is bound (never both at once):
 * - `options` — client-side filtering only, for short/fixed lists (no server round-trip,
 *   no suggestions — matches how Statut/Type de véhicule etc. stay plain selects).
 * - `search` — server-backed, debounced (same debounceTime/distinctUntilChanged/switchMap
 *   shape as the app's one existing debounced search, global-search.component.ts), for
 *   long/dynamic lists (Client, Vehicle).
 *
 * `getSuggestions` and `loadPage` are optional and orthogonal to the mode above (both only
 * meaningful in `search` mode). `getSuggestions`, when provided, shows a short
 * "Récents"/"Fréquents" list on open while the query is empty. `loadPage`, when provided,
 * additionally (or alone) shows a "Tous" section below it — a paginated browse-everything
 * list loaded lazily and extended via infinite scroll. Both disappear the moment the user
 * types a character.
 *
 * Built on a hand-rolled signal-driven index for keyboard nav rather than CDK's
 * ActiveDescendantKeyManager (which expects a QueryList<Highlightable> of static
 * directives) — the option list here is a plain reactive array of plain data, and this
 * app is zoneless, so keeping the highlighted-index state as a single signal keeps the
 * update path simple and predictable (no separate Highlightable contract to keep in
 * sync). ARIA output (role=combobox/listbox/option, aria-activedescendant) is identical
 * either way.
 */
@Component({
  selector: 'ds-searchable-select',
  standalone: true,
  templateUrl: './ds-searchable-select.component.html',
  styleUrl: './ds-searchable-select.component.scss',
  // Without this, Angular reflects the `id` input as a literal HTML attribute on
  // the host *in addition* to instanceInputId() applying it to the inner
  // button/input — two elements sharing one id, and <label for="…"> resolving to
  // the non-focusable host instead of the real control (audit finding).
  host: { '[attr.id]': 'null' },
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: DsSearchableSelectComponent,
      multi: true,
    },
  ],
})
export class DsSearchableSelectComponent implements ControlValueAccessor {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly instanceId = `ds-searchable-select-${nextInstanceId++}`;

  readonly label = input<string>();
  /** Accessible name for contexts with no visible `label` (e.g. an inline list-filter) — same role as a native input's aria-label. */
  readonly ariaLabel = input<string>();
  readonly placeholder = input('Rechercher…');
  readonly id = input<string>();
  readonly required = input(false);
  /** Passed through by the consuming form's own [attr.aria-describedby]-style error binding — same .field-error pattern as native inputs. */
  readonly errorMessage = input<string | null>(null);
  /** Short/fixed-list mode — filtered entirely client-side, no network call. */
  readonly options = input<SearchableSelectOption[]>([]);
  /** Long/dynamic-list mode — server search, debounced. Mutually exclusive with relying on `options` for filtering. */
  readonly search = input<((query: string) => Observable<SearchableSelectOption[]>) | undefined>(undefined);
  /** Shown on open while the query is empty; disappears once the user types. */
  readonly getSuggestions = input<(() => Observable<SearchableSelectSuggestions>) | undefined>(undefined);
  /**
   * Optional lazy "Tous" section — a paginated browse-everything list shown under the
   * suggestions (or alone, if `getSuggestions` isn't set) while the query is empty, loaded
   * ALL_PAGE_SIZE items at a time and extended via infinite scroll. Orthogonal to
   * `getSuggestions`: either, both, or neither may be provided. Independent of `options`
   * vs `search` mode too — e.g. Vehicle stays in `options` mode (a per-client list, already
   * eager-loaded for other reasons) yet still gets a real "Tous" backed by this function,
   * while typing still filters the eager-loaded `options()` locally rather than `search`ing
   * — a deliberate, low-risk simplification over giving every `loadPage` consumer a full
   * `search` mode as well.
   */
  readonly loadPage = input<((offset: number, limit: number) => Observable<SearchableSelectOption[]>) | undefined>(
    undefined
  );
  /**
   * Edit-mode display fallback: the currently-selected option's { id, label }, for when
   * `search` mode is active and the preloaded results/suggestions don't happen to
   * contain it (e.g. editing a record whose client wasn't in the last search). Value
   * sent to the form is still always just the id — this only affects what's displayed.
   */
  readonly initialOption = input<SearchableSelectOption | null>(null);
  readonly multiple = input(false);
  /**
   * UI-level disable (e.g. "no client picked yet") — distinct from the CVA-driven
   * disabled state below. Deliberately does NOT call FormControl.disable(): a
   * disabled reactive-forms control is excluded from its parent group's validity
   * aggregation, which would let a still-empty required field slip a form through
   * as valid. This only blocks interaction, exactly like the native <select
   * [disabled]> attribute it replaces. Named `uiDisabled` rather than `disabled` —
   * Angular's ReactiveFormsModule warns (disabledAttrWarning) about any element
   * carrying both a `formControlName`/`formControl` and a same-named `disabled`
   * input, assuming a conflict with FormControl.disable(); this isn't that.
   */
  readonly uiDisabled = input(false);
  /**
   * Optional cache-busting key for `getSuggestions` (e.g. the id of whatever the
   * suggestions are scoped to). Suggestions are otherwise fetched once per component
   * instance and cached — fine for an unscoped source, wrong for a source whose scope
   * can change under a long-lived instance (e.g. Vehicle suggestions scoped to
   * whichever Client is currently selected elsewhere in the same form).
   */
  readonly suggestionsKey = input<unknown>(undefined);
  /**
   * When true, a typed query with strictly zero matches (`visibleOptions()` empty — not just
   * "no exact match", since a partial match means the user probably wants an existing option,
   * not a near-duplicate) offers a "Utiliser « query »" pseudo-option. Selecting it behaves
   * exactly like picking a real option, via the existing `selectOption()` path — the emitted
   * value is simply the trimmed typed string itself (`id === label`), which is what a plain
   * text-column consumer (e.g. a future Marque/Modèle picker backed by vehicles.marque/modele
   * strings) expects: no "is this persisted yet?" distinction leaks into the form value, the
   * create-if-not-exists check happens downstream at submit time, not here.
   */
  readonly allowFreeText = input(false);

  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly loading = signal(false);
  protected readonly highlightedIndex = signal(-1);
  private readonly cvaDisabled = signal(false);
  protected readonly isDisabled = computed(() => this.cvaDisabled() || this.uiDisabled());

  private readonly serverResults = signal<SearchableSelectOption[] | null>(null);
  private readonly suggestions = signal<SearchableSelectSuggestions | null>(null);
  protected readonly suggestionsLoading = signal(false);
  private suggestionsFetched = false;

  /** Lazy "Tous" section (see `loadPage` doc) — fetched once per instance, like suggestions. */
  protected readonly allItems = signal<SearchableSelectOption[]>([]);
  protected readonly allLoading = signal(false);
  private allFetched = false;
  private allExhausted = false;
  private allGeneration = 0;

  private readonly selectedIds = signal<(string | number)[]>([]);

  protected readonly instanceInputId = computed(() => this.id() ?? this.instanceId);
  protected readonly listboxId = `${this.instanceId}-listbox`;
  protected readonly errorId = `${this.instanceId}-error`;

  protected readonly selectedOptions = computed<SearchableSelectOption[]>(() =>
    this.selectedIds().map((optId) => this.resolveOptionLabel(optId))
  );

  private readonly filteredLocalOptions = computed<SearchableSelectOption[]>(() => {
    const query = this.query();
    const all = this.options();
    if (!normalizeForSearch(query)) {
      return all;
    }
    // Tolerant match ("ab992" finds "AB 992 KH"), best answers first (Array.sort is stable: ties keep their order).
    return all
      .filter((o) => matchesSearch(o.label, query) || (!!o.keywords && matchesSearch(o.keywords, query)))
      .sort((a, b) => searchRank(a.label, query) - searchRank(b.label, query));
  });

  protected readonly visibleOptions = computed<SearchableSelectOption[]>(() =>
    this.search() ? (this.serverResults() ?? []) : this.filteredLocalOptions()
  );

  /**
   * "Did you mean…?" nudge — options() mode only (client-side, already-loaded corpus).
   * search() mode's zero-result case already self-corrects in real time as the user keeps
   * typing (debounced server search), so a client-side guess there would add complexity
   * for little gain (plan Bloc D decision).
   */
  protected readonly didYouMeanSuggestion = computed<string | null>(() => {
    if (this.search() || this.query().trim().length === 0 || this.filteredLocalOptions().length > 0) {
      return null;
    }
    return closestMatch(this.query(), this.options().map((o) => o.label));
  });

  protected applyDidYouMean(): void {
    const suggestion = this.didYouMeanSuggestion();
    if (suggestion) {
      this.query.set(suggestion);
    }
  }

  /**
   * "Utiliser « query »" pseudo-option (see `allowFreeText` doc) — only offered on a strictly
   * zero-result query, in either `options` or `search` mode, and never while suggestions/"Tous"
   * are showing (empty query) or below the search min-length threshold.
   */
  protected readonly freeTextOption = computed<SearchableSelectOption | null>(() => {
    if (!this.allowFreeText()) {
      return null;
    }
    const trimmed = this.query().trim();
    if (!trimmed) {
      return null;
    }
    if (this.showSuggestions() || this.showAllSection() || this.belowMinLength() || this.emptyPrompt()) {
      return null;
    }
    if (this.visibleOptions().length > 0 || this.loading()) {
      return null;
    }
    return { id: trimmed, label: trimmed };
  });

  protected readonly showSuggestions = computed(
    () => this.query().trim().length === 0 && !!this.getSuggestions()
  );

  /** Lazy "Tous" section — empty query, `loadPage` configured. Independent of `getSuggestions`. */
  protected readonly showAllSection = computed(() => this.query().trim().length === 0 && !!this.loadPage());

  /** True once the query is non-empty but below the server-search threshold — a distinct state from "no results yet". */
  protected readonly belowMinLength = computed(() => {
    const len = this.query().trim().length;
    return !!this.search() && len > 0 && len < MIN_QUERY_LENGTH;
  });

  /** Server-search mode, empty query, no suggestions AND no "Tous" configured — nothing has been searched yet. */
  protected readonly emptyPrompt = computed(
    () => !!this.search() && !this.showSuggestions() && !this.showAllSection() && this.query().trim().length === 0
  );

  /** Flattened, in-render-order list driving keyboard nav indices — mirrors whichever branch the template actually renders. */
  protected readonly activeItems = computed<SearchableSelectOption[]>(() => {
    if (this.showSuggestions() || this.showAllSection()) {
      const s = this.suggestions();
      return [
        ...(s?.contextual?.options ?? []),
        ...(s?.recents ?? []),
        ...(s?.frequents ?? []),
        ...(this.showTeamRecents() ? (s?.teamRecents ?? []) : []),
        ...(this.showAllSection() ? this.allItems() : []),
      ];
    }
    const freeText = this.freeTextOption();
    return freeText ? [...this.visibleOptions(), freeText] : this.visibleOptions();
  });

  protected readonly contextualCount = computed(() => this.suggestions()?.contextual?.options.length ?? 0);
  protected readonly contextualLabel = computed(() => this.suggestions()?.contextual?.label ?? '');
  protected readonly recentsCount = computed(() => this.suggestions()?.recents.length ?? 0);
  protected readonly frequentsCount = computed(() => this.suggestions()?.frequents.length ?? 0);
  protected readonly teamRecentsCount = computed(() => (this.showTeamRecents() ? (this.suggestions()?.teamRecents?.length ?? 0) : 0));
  // Where each section starts in activeItems() (the contextual block, when there is one, comes first).
  protected readonly frequentsStart = computed(() => this.contextualCount() + this.recentsCount());
  protected readonly teamStart = computed(() => this.frequentsStart() + this.frequentsCount());
  protected readonly allStart = computed(() => this.teamStart() + this.teamRecentsCount());
  /** Only shown when the user has zero personal récents/fréquents — never alongside them. */
  protected readonly showTeamRecents = computed(
    () => this.recentsCount() === 0 && this.frequentsCount() === 0 && (this.suggestions()?.teamRecents?.length ?? 0) > 0
  );

  protected readonly highlightedOptionId = computed(() => {
    const idx = this.highlightedIndex();
    return idx >= 0 ? this.optionId(idx) : null;
  });

  private readonly queryChanges = new Subject<string>();
  private onChangeFn: (value: unknown) => void = () => {};
  private onTouchedFn: () => void = () => {};

  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  constructor() {
    this.queryChanges
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((value) => {
          const searchFn = this.search();
          if (!searchFn || value.trim().length < MIN_QUERY_LENGTH) {
            this.loading.set(false);
            return of<SearchableSelectOption[] | null>(null);
          }
          this.loading.set(true);
          return searchFn(value);
        })
      )
      .subscribe((results) => {
        if (results !== null) {
          this.serverResults.set(results);
        }
        this.loading.set(false);
      });

    // Focus the search input the instant it appears (closed→open swaps a <button> for an
    // <input> via @if) — reading searchInputRef() inside the effect makes it re-run once
    // the signal query resolves post-render, not synchronously on open.set(), which is
    // what a zoneless app needs here.
    effect(() => {
      if (this.open()) {
        this.searchInputRef()?.nativeElement.focus();
      }
    });

    // Re-arm suggestions and the lazy "Tous" page when their scope changes under a live
    // instance (see `suggestionsKey` doc above) — no-op when the input is left unbound.
    // Bumping `allGeneration` here (not on every keystroke) discards only a late response
    // from a since-abandoned scope — see `fetchAllPage` doc for why typing alone must NOT
    // discard an in-flight fetch.
    effect(() => {
      this.suggestionsKey();
      this.suggestionsFetched = false;
      this.suggestions.set(null);
      this.allFetched = false;
      this.allExhausted = false;
      this.allGeneration++;
      this.allItems.set([]);
    });
  }

  writeValue(value: unknown): void {
    if (value === null || value === undefined) {
      this.selectedIds.set([]);
      return;
    }
    this.selectedIds.set(this.multiple() && Array.isArray(value) ? value : [value as string | number]);
  }

  registerOnChange(fn: (value: unknown) => void): void {
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }

  protected isSelected(optionId: string | number): boolean {
    return this.selectedIds().includes(optionId);
  }

  /** Public (not just template-internal) so a consumer can open the panel programmatically — e.g. auto-opening a picker whose value is ambiguous after a prefill (see dossier-form's vehicle field). */
  openPanel(): void {
    if (this.isDisabled()) {
      return;
    }
    this.open.set(true);
    this.query.set('');
    this.highlightedIndex.set(-1);
    this.serverResults.set(null);
    this.loadSuggestionsOnce();
    this.loadAllFirstPageOnce();
  }

  /** Infinite scroll for the "Tous" section — fires the next page shortly before the user hits the physical bottom. */
  protected onPanelScroll(event: Event): void {
    if (!this.showAllSection() || this.allLoading() || this.allExhausted) {
      return;
    }
    const el = event.target as HTMLElement;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < ALL_SCROLL_THRESHOLD_PX) {
      this.loadNextAllPage();
    }
  }

  protected close(): void {
    if (!this.open()) {
      return;
    }
    this.open.set(false);
    this.onTouchedFn();
  }

  protected onInput(value: string): void {
    this.query.set(value);
    this.highlightedIndex.set(-1);
    if (this.search()) {
      this.queryChanges.next(value);
    }
  }

  protected selectOption(option: SearchableSelectOption): void {
    if (this.multiple()) {
      const current = this.selectedIds();
      const next = current.includes(option.id)
        ? current.filter((optId) => optId !== option.id)
        : [...current, option.id];
      this.selectedIds.set(next);
      this.onChangeFn(next);
      this.query.set('');
      this.highlightedIndex.set(-1);
    } else {
      this.selectedIds.set([option.id]);
      this.onChangeFn(option.id);
      this.close();
    }
    this.onTouchedFn();
  }

  protected onKeydown(event: KeyboardEvent): void {
    const items = this.activeItems();
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.moveHighlight(1, items.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.moveHighlight(-1, items.length);
        break;
      case 'Enter': {
        event.preventDefault();
        const idx = this.highlightedIndex();
        if (idx >= 0 && idx < items.length) {
          this.selectOption(items[idx]);
        }
        break;
      }
      case 'Escape':
        event.preventDefault();
        this.close();
        break;
    }
  }

  protected optionId(index: number): string {
    return `${this.instanceId}-option-${index}`;
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (this.open() && target instanceof Node && !this.elementRef.nativeElement.contains(target)) {
      this.close();
    }
  }

  private moveHighlight(delta: number, length: number): void {
    if (length === 0) {
      return;
    }
    const current = this.highlightedIndex();
    const next = current < 0 ? (delta > 0 ? 0 : length - 1) : (current + delta + length) % length;
    this.highlightedIndex.set(next);
  }

  private loadSuggestionsOnce(): void {
    const fn = this.getSuggestions();
    if (!fn || this.suggestionsFetched) {
      return;
    }
    this.suggestionsFetched = true;
    this.suggestionsLoading.set(true);
    fn().subscribe((groups) => {
      this.suggestions.set(this.withoutContextualDuplicates(groups));
      this.suggestionsLoading.set(false);
    });
  }

  /** A pick already listed in the `contextual` section is not repeated in Récents / Fréquents / équipe. */
  private withoutContextualDuplicates(groups: SearchableSelectSuggestions): SearchableSelectSuggestions {
    const contextual = groups.contextual?.options ?? [];
    if (contextual.length === 0) {
      return groups;
    }
    const taken = new Set(contextual.map((o) => o.id));
    const keep = (list: SearchableSelectOption[]) => list.filter((o) => !taken.has(o.id));
    return { ...groups, recents: keep(groups.recents), frequents: keep(groups.frequents), teamRecents: groups.teamRecents ? keep(groups.teamRecents) : undefined };
  }

  private loadAllFirstPageOnce(): void {
    const fn = this.loadPage();
    if (!fn || this.allFetched) {
      return;
    }
    this.allFetched = true;
    this.fetchAllPage(fn, 0);
  }

  private loadNextAllPage(): void {
    const fn = this.loadPage();
    if (!fn) {
      return;
    }
    this.fetchAllPage(fn, this.allItems().length);
  }

  /**
   * Fires immediately alongside suggestions on open rather than after a delay — a panel
   * stays open far longer than any reasonable debounce while the user reads suggestions,
   * so a delay would rarely save a request in practice while adding a cancellable-timer
   * state machine for little gain. No HTTP-level cancellation on typing either: the
   * template simply stops rendering `allItems` the instant the query is non-empty
   * (`showAllSection`), and a still-in-flight fetch resolving after the user clears the
   * query back to empty is a result we *want* to keep, not discard. `allGeneration` exists
   * only to drop a response that arrives after `suggestionsKey` has since moved on to a
   * different scope (see the reset effect in the constructor).
   */
  private fetchAllPage(fn: (offset: number, limit: number) => Observable<SearchableSelectOption[]>, offset: number): void {
    const generation = this.allGeneration;
    this.allLoading.set(true);
    fn(offset, ALL_PAGE_SIZE).subscribe((results) => {
      if (generation !== this.allGeneration) {
        return;
      }
      this.allLoading.set(false);
      this.allItems.update((existing) => (offset === 0 ? results : [...existing, ...results]));
      if (results.length < ALL_PAGE_SIZE) {
        this.allExhausted = true;
      }
    });
  }

  private resolveOptionLabel(optionId: string | number): SearchableSelectOption {
    const fromOptions = this.options().find((o) => o.id === optionId);
    if (fromOptions) {
      return fromOptions;
    }
    const s = this.suggestions();
    const fromSuggestions = s ? [...(s.contextual?.options ?? []), ...s.recents, ...s.frequents, ...(s.teamRecents ?? [])].find((o) => o.id === optionId) : undefined;
    if (fromSuggestions) {
      return fromSuggestions;
    }
    const fromResults = this.serverResults()?.find((o) => o.id === optionId);
    if (fromResults) {
      return fromResults;
    }
    const fromAll = this.allItems().find((o) => o.id === optionId);
    if (fromAll) {
      return fromAll;
    }
    const init = this.initialOption();
    if (init && init.id === optionId) {
      return init;
    }
    return { id: optionId, label: String(optionId) };
  }
}
