import { Injectable, NgZone, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface UndoToastOptions {
  message: string;
  /** Runs once the grace window closes without an undo — the real destructive call goes here. */
  onExpire: () => void;
  /** Runs if the user clicks Annuler — restores the optimistic UI. Never triggers HTTP. */
  onUndo?: () => void;
  /** Registry key (e.g. `clients:42`) so callers can hide a row mid-deletion from concurrent reloads via isPending(). */
  key?: string;
  durationMs?: number;
}

export interface PendingToast {
  id: number;
  message: string;
  durationMs: number;
  paused: boolean;
}

interface PendingEntry {
  onExpire: () => void;
  onUndo?: () => void;
  key?: string;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
  remainingMs: number;
  segmentStartedAt: number;
}

/**
 * Global, app-wide "Undo" toast stack — mounted once in app.html, driven by
 * this service's `toasts` signal (see ConfirmDialogService for the identical
 * single-instance pattern). Unlike the pre-Bloc-2 version, this does NOT sit
 * on top of soft-delete: showUndo() holds the real action (onExpire) hostage
 * behind a timer instead of offering to reverse something already done.
 * undo() cancels it (no HTTP ever sent); letting the timer run — or hitting
 * the toast's dismiss button, which now means "do it now" — fires onExpire.
 */
@Injectable({ providedIn: 'root' })
export class UndoToastService {
  private readonly ngZone = inject(NgZone);
  private readonly platformId = inject(PLATFORM_ID);

  readonly toasts = signal<readonly PendingToast[]>([]);

  private nextId = 0;
  private readonly entries = new Map<number, PendingEntry>();
  private readonly pendingKeys = new Set<string>();

  constructor() {
    // Best-effort: flush pending deletions if the tab is closed/hidden mid-window.
    // If this never fires (hard crash, killed process), nothing was lost — the
    // row simply never got deleted, which is the safe failure mode by design.
    if (isPlatformBrowser(this.platformId)) {
      window.addEventListener('pagehide', () => this.flushAll());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.flushAll();
        }
      });
    }
  }

  /** @param options.durationMs How long the toast stays visible — defaults to 6000ms. */
  showUndo(options: UndoToastOptions): number {
    const id = ++this.nextId;
    const durationMs = options.durationMs ?? 6000;

    if (options.key) {
      this.pendingKeys.add(options.key);
    }

    this.entries.set(id, {
      onExpire: options.onExpire,
      onUndo: options.onUndo,
      key: options.key,
      timeoutHandle: null,
      remainingMs: durationMs,
      segmentStartedAt: 0,
    });

    this.toasts.update((list) => [...list, { id, message: options.message, durationMs, paused: false }]);
    this.armTimer(id);
    return id;
  }

  /** Called by the toast's "Annuler" button — cancels the pending action, no HTTP ever sent. */
  undo(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }
    this.settle(id, entry);
    entry.onUndo?.();
  }

  /** Forces immediate expiry — runs onExpire right now. Used by the toast's dismiss (✕) button and flushAll(). */
  commit(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }
    this.settle(id, entry);
    entry.onExpire();
  }

  /** Called on mouseenter — freezes this toast's countdown so it can't expire while being read. */
  pause(id: number): void {
    const entry = this.entries.get(id);
    if (!entry || !entry.timeoutHandle) {
      return;
    }
    this.clearTimer(entry);
    entry.remainingMs = Math.max(0, entry.remainingMs - (Date.now() - entry.segmentStartedAt));
    this.toasts.update((list) => list.map((t) => (t.id === id ? { ...t, paused: true } : t)));
  }

  /** Called on mouseleave — resumes the countdown from exactly where pause() left it. */
  resume(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }
    this.toasts.update((list) => list.map((t) => (t.id === id ? { ...t, paused: false } : t)));
    this.armTimer(id);
  }

  /** True while a deletion for this key hasn't actually happened server-side yet. */
  isPending(key: string): boolean {
    return this.pendingKeys.has(key);
  }

  /** Drops a key from the registry without touching any toast — used after the deferred call settles. */
  clearPending(key: string): void {
    this.pendingKeys.delete(key);
  }

  /** Commits every pending toast immediately, oldest first — e.g. on logout or page hide. */
  flushAll(): void {
    for (const id of Array.from(this.entries.keys())) {
      this.commit(id);
    }
  }

  private settle(id: number, entry: PendingEntry): void {
    this.clearTimer(entry);
    this.entries.delete(id);
    if (entry.key) {
      this.pendingKeys.delete(entry.key);
    }
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  private armTimer(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }
    entry.segmentStartedAt = Date.now();
    this.ngZone.runOutsideAngular(() => {
      entry.timeoutHandle = setTimeout(() => {
        this.ngZone.run(() => this.commit(id));
      }, entry.remainingMs);
    });
  }

  private clearTimer(entry: PendingEntry): void {
    if (entry.timeoutHandle) {
      clearTimeout(entry.timeoutHandle);
      entry.timeoutHandle = null;
    }
  }
}
