import { Injectable, signal, computed } from '@angular/core';

/**
 * Tracks in-flight HTTP requests by key, reference-counted so N overlapping
 * start(key) calls require N stop(key) calls before the key clears — a plain
 * presence Set would make the key (and e.g. the global progress bar) go
 * inactive as soon as the FIRST of several concurrent requests under that
 * key finished, even while others were still in flight.
 * Use `global` key for app-wide spinner, or per-feature keys for local loaders.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly activeCounts = signal<Map<string, number>>(new Map());

  readonly globalLoading = computed(() => (this.activeCounts().get('global') ?? 0) > 0);

  isLoading(key: string): boolean {
    return (this.activeCounts().get(key) ?? 0) > 0;
  }

  start(key = 'global'): void {
    this.activeCounts.update((counts) => {
      const next = new Map(counts);
      next.set(key, (next.get(key) ?? 0) + 1);
      return next;
    });
  }

  stop(key = 'global'): void {
    this.activeCounts.update((counts) => {
      const next = new Map(counts);
      const remaining = (next.get(key) ?? 0) - 1;
      if (remaining > 0) {
        next.set(key, remaining);
      } else {
        next.delete(key);
      }
      return next;
    });
  }

  reset(): void {
    this.activeCounts.set(new Map());
  }
}
