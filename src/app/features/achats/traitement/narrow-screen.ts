import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** The width (in px) at and under which « Traitement » turns into a one-column, list-then-detail layout. */
export const NARROW_MAX_WIDTH = 760;

/** True while the window is `NARROW_MAX_WIDTH` px wide or less (follows a resize; call in an injection context). */
export function narrowScreen(): Signal<boolean> {
  const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(`(max-width: ${NARROW_MAX_WIDTH}px)`) : null;
  const narrow = signal(query?.matches ?? false);
  if (query) {
    const listener = (event: MediaQueryListEvent) => narrow.set(event.matches);
    query.addEventListener('change', listener);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', listener));
  }
  return narrow.asReadonly();
}
