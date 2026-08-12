import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { StorageService } from './storage.service';

interface ScrollRecord {
  scrollTop: number;
  savedAt: number;
}

const MAX_AGE_MS = 10 * 60 * 1000;

/**
 * Remembers scroll position per (route, user) for up to 10 minutes — restores it when the
 * user returns to a list (or a long internal scroll area, e.g. dossier-detail's Historique)
 * shortly after leaving, instead of always resetting to the top (plan Bloc I). No real
 * infinite-scroll feed exists in this app (everything else is paginated via ds-pagination),
 * so "position" here is a plain scrollTop snapshot, not a page/cursor to replay.
 */
@Injectable({ providedIn: 'root' })
export class ScrollMemoryService {
  private readonly storage = inject(StorageService);
  private readonly authService = inject(AuthService);

  save(key: string, scrollTop: number): void {
    const storageKey = this.storageKey(key);
    if (scrollTop <= 0) {
      this.storage.removeItem(storageKey);
      return;
    }
    const record: ScrollRecord = { scrollTop, savedAt: Date.now() };
    this.storage.setItem(storageKey, JSON.stringify(record));
  }

  /** Returns the saved scrollTop if still within the 10-minute window, else null (and clears any stale entry). */
  restore(key: string): number | null {
    const storageKey = this.storageKey(key);
    const raw = this.storage.getItem(storageKey);
    if (!raw) {
      return null;
    }
    try {
      const record = JSON.parse(raw) as ScrollRecord;
      if (Date.now() - record.savedAt > MAX_AGE_MS) {
        this.storage.removeItem(storageKey);
        return null;
      }
      return record.scrollTop;
    } catch {
      return null;
    }
  }

  private storageKey(key: string): string {
    const userId = this.authService.currentUser?.id ?? 'anon';
    return `scroll:${userId}:${key}`;
  }
}
