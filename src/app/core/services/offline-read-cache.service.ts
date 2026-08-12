import { Injectable } from '@angular/core';

interface OfflineEntry<T> {
  data: T;
  syncedAt: Date;
}

/**
 * Bloc 3 PWA — "dernière version connue" store for read-only offline consultation
 * (Clients/Véhicules/Dossiers lists, Dossier detail). Deliberately in-memory only
 * (a plain root-provided singleton, not localStorage/IndexedDB): the requirement is
 * "déjà chargée pendant la session", which a client-side SPA satisfies without ever
 * reloading the page — surviving a hard refresh while offline isn't in scope, and
 * would need the Bloc-1 app-shell cache to even get this far to begin with. Callers
 * save a snapshot after every successful load and fall back to it only when a fetch
 * fails at the network level (see `isNetworkFailure` in each consuming component) —
 * never used to skip a live request that could otherwise succeed.
 */
@Injectable({ providedIn: 'root' })
export class OfflineReadCacheService {
  private readonly store = new Map<string, OfflineEntry<unknown>>();

  save<T>(key: string, data: T): void {
    this.store.set(key, { data, syncedAt: new Date() });
  }

  get<T>(key: string): OfflineEntry<T> | null {
    return (this.store.get(key) as OfflineEntry<T> | undefined) ?? null;
  }
}
