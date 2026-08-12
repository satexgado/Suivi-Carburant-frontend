import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { StorageService } from './storage.service';

const MAX_TERMS = 5;

/** Last 5 terms typed into the global search bar, shown on empty-box focus. */
@Injectable({ providedIn: 'root' })
export class RecentSearchesService {
  private readonly storage = inject(StorageService);
  private readonly authService = inject(AuthService);

  readonly recent = signal<string[]>(this.load());

  /** Moves an already-present term to the front instead of duplicating it. */
  record(term: string): void {
    const trimmed = term.trim();
    if (!trimmed) {
      return;
    }
    const next = [trimmed, ...this.recent().filter((t) => t.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_TERMS);
    this.recent.set(next);
    this.storage.setItem(this.storageKey(), JSON.stringify(next));
  }

  private load(): string[] {
    const raw = this.storage.getItem(this.storageKey());
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string').slice(0, MAX_TERMS) : [];
    } catch {
      return [];
    }
  }

  private storageKey(): string {
    const userId = this.authService.currentUser?.id ?? 'anon';
    return `recent-searches:${userId}`;
  }
}
