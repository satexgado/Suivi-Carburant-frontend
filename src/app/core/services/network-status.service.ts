import { Injectable, Inject, PLATFORM_ID, signal, computed, effect } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * App-wide connectivity signal (Bloc 2 — cache réseau-first pour les données de référence).
 * `online` mirrors the browser's own connectivity state — the only signal a page can read
 * without a live network probe. A GET to a Bloc-2 reference endpoint (données de référence
 * Saisie — régions/sites/motifs/domaines, types de documents, centre d'aide) that resolves
 * successfully while `online()` is false can only have been served by the service worker's
 * `freshness` dataGroup cache (a real network call couldn't have succeeded) — that is the
 * one case this service can prove with certainty, so `markReferenceDataFromCache()` only
 * ever fires then. The rarer case — network nominally up but slow enough that the SW's own
 * freshness timeout already fell back to cache — isn't distinguishable through any public
 * Angular SW API, so it isn't covered by `referenceDataFromCache`; documented rather than
 * faked with a timing heuristic that would be unreliable to begin with (near-zero latency
 * on localhost, for one).
 */
@Injectable({ providedIn: 'root' })
export class NetworkStatusService {
  private readonly isBrowser: boolean;

  private readonly _online = signal(true);
  readonly online = this._online.asReadonly();

  private readonly _referenceDataFromCache = signal(false);
  readonly referenceDataFromCache = this._referenceDataFromCache.asReadonly();

  // How many ds-offline-banner instances are currently showing (usually 0 or 1 — only one
  // screen is ever mounted at a time, but a counter tolerates more without special-casing).
  // Lets the shell suppress its own ds-offline-badge while a screen's own banner is already
  // telling the user they're offline (audit finding, step 14 B6: the two used to render
  // simultaneously with overlapping-but-not-identical wording) — the banner is strictly
  // more specific (names the screen's own last-sync time), so it wins.
  private readonly _activeBannerCount = signal(0);
  readonly bannerActive = computed(() => this._activeBannerCount() > 0);

  // F1 — unified connectivity presentation. A screen registers itself here whenever it
  // falls back to a cached snapshot (see markScreenStale), instead of rendering its own
  // ad-hoc banner. Keyed by screen (e.g. 'historique-list') since several screens can be
  // stale independently; a Map (not a count) also lets `reconnecting` know once ALL of them
  // have cleared, not just one.
  private readonly _staleScreens = signal<Map<string, Date | null>>(new Map());
  readonly staleScreens = this._staleScreens.asReadonly();
  readonly anyScreenStale = computed(() => this._staleScreens().size > 0);

  // True from the moment the browser reports back online until every screen that was
  // stale has successfully reloaded (each screen's own reconnect effect drives that via
  // clearScreenStale) — a real "syncing" state, not a cosmetic timer.
  private readonly _reconnecting = signal(false);
  readonly reconnecting = this._reconnecting.asReadonly();

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
    if (this.isBrowser) {
      this._online.set(navigator.onLine);
      window.addEventListener('online', () => this._online.set(true));
      window.addEventListener('offline', () => {
        this._online.set(false);
        this._reconnecting.set(false);
      });
    }

    // Back online — the next fetch of any Bloc-2 endpoint will be live again, so the
    // "served from cache" flag from the outage no longer applies.
    effect(() => {
      if (this._online()) {
        this._referenceDataFromCache.set(false);
      }
    });

    // Entering reconnecting state only happens on the online transition itself (checked
    // against the stale set at that moment) — staying online never re-triggers it once a
    // screen has cleared. Leaving it happens reactively, as soon as the stale set empties.
    let wasOnline = this.isBrowser ? navigator.onLine : true;
    effect(() => {
      const online = this._online();
      if (online && !wasOnline && this._staleScreens().size > 0) {
        this._reconnecting.set(true);
      }
      wasOnline = online;
    });
    effect(() => {
      if (this._staleScreens().size === 0) {
        this._reconnecting.set(false);
      }
    });
  }

  /** Called from a reference-data service's response pipe — see class doc for when this is provable. */
  markReferenceDataFromCache(): void {
    if (!this._online()) {
      this._referenceDataFromCache.set(true);
    }
  }

  /** Called by ds-offline-banner whenever its own `active` input flips — see bannerActive doc above. */
  registerBannerActive(isActive: boolean): void {
    this._activeBannerCount.update((count) => Math.max(0, count + (isActive ? 1 : -1)));
  }

  /** A screen's load() fell back to a cached snapshot — see staleScreens doc above. */
  markScreenStale(key: string, syncedAt: Date | null): void {
    this._staleScreens.update((screens) => new Map(screens).set(key, syncedAt));
  }

  /** A screen's load() succeeded live again — call on success and on the screen's own destroy. */
  clearScreenStale(key: string): void {
    this._staleScreens.update((screens) => {
      if (!screens.has(key)) {
        return screens;
      }
      const next = new Map(screens);
      next.delete(key);
      return next;
    });
  }
}
