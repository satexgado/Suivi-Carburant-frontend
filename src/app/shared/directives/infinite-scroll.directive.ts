import { Directive, ElementRef, effect, inject, input, output } from '@angular/core';

/**
 * Infinite scroll of a page: put it on an (empty, invisible) element right under the list — the sentinel. It emits
 * `(appInfiniteScroll)` each time the sentinel comes within `scrollMargin` of the viewport, i.e. the reader is about to run
 * out of rows and the next page should load.
 *
 * Observation stops while `scrollDisabled` is true (a page is loading, or the list is complete) and starts again when it
 * turns false: a fresh observation reports the current state at once, so a page that is still too short to push the
 * sentinel out of view keeps loading until it is — no scroll event is ever needed.
 */
@Directive({ selector: '[appInfiniteScroll]' })
export class InfiniteScrollDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** How far before the sentinel enters the viewport the next page is asked for. */
  readonly scrollMargin = input('300px');
  readonly scrollDisabled = input(false);

  readonly appInfiniteScroll = output<void>();

  constructor() {
    effect((onCleanup) => {
      if (this.scrollDisabled() || typeof IntersectionObserver === 'undefined') {
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.appInfiniteScroll.emit();
          }
        },
        { rootMargin: this.scrollMargin() },
      );
      observer.observe(this.host.nativeElement);
      onCleanup(() => observer.disconnect());
    });
  }
}
