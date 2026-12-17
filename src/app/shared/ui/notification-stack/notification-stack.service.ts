import { Injectable, NgZone, inject, signal } from '@angular/core';

export type NotificationVariant = 'info' | 'success' | 'error' | 'warning' | 'action';

export interface NotificationStackItem {
  id: number;
  variant: NotificationVariant;
  title?: string;
  message: string;
  durationMs: number;
  paused: boolean;
  /** Only set for variant 'action' — e.g. "Annuler". Plain notifications only ever show the ✕. */
  actionLabel?: string;
}

export interface PushOptions {
  variant: NotificationVariant;
  message: string;
  title?: string;
  durationMs?: number;
  actionLabel?: string;
  /** Runs when the grace window elapses, or the toast's own ✕ is clicked — for a plain
   * notification this is typically omitted (✕ then just closes it, no side effect). For
   * an 'action' toast (see UndoToastService) this is the real deferred work. */
  onExpire?: () => void;
  /** Runs when actionLabel's button is clicked — cancels onExpire, never fires it. */
  onAction?: () => void;
}

interface StackEntry {
  onExpire?: () => void;
  onAction?: () => void;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
  remainingMs: number;
  segmentStartedAt: number;
}

/**
 * Single, app-wide notification stack (audit v2, F5) — mounted once via
 * NotificationStackComponent (app.html), bottom-center. Replaces 2 of the 3 independent
 * toast systems the audit found (ngx-toastr for NotificationService, UndoToastComponent's
 * own stack): both now push into this shared queue instead of rendering separately, so a
 * plain success/error and a pending undo never visually overlap or stack in 2 different
 * corners of the screen. RefreshToastComponent (concurrent-edit banners + the service-worker
 * update prompt) stays separate on purpose — it's persistent (no timer) and its visibility is
 * driven by long-lived reactive signals (RemoteUpdateWatcherService/AppUpdateService) across
 * 4 unrelated call sites, not one-shot pushes; folding it in here would touch 3 detail
 * screens + the app-update flow for a purely cosmetic gain, disproportionate to F5's actual
 * complaint (redundant *toast* stacking), which only ever concerned these first two.
 */
@Injectable({ providedIn: 'root' })
export class NotificationStackService {
  private readonly ngZone = inject(NgZone);

  readonly items = signal<readonly NotificationStackItem[]>([]);

  private nextId = 0;
  private readonly entries = new Map<number, StackEntry>();

  push(options: PushOptions): number {
    // The same plain message already on screen (several requests failing at once) is shown once, its countdown restarted.
    if (!options.onExpire && !options.onAction) {
      const twin = this.items().find((i) => i.variant === options.variant && i.title === options.title && i.message === options.message);
      if (twin) {
        this.restart(twin.id);
        return twin.id;
      }
    }
    const id = ++this.nextId;
    const durationMs = options.durationMs ?? 5000;

    this.entries.set(id, {
      onExpire: options.onExpire,
      onAction: options.onAction,
      timeoutHandle: null,
      remainingMs: durationMs,
      segmentStartedAt: 0,
    });

    this.items.update((list) => [
      ...list,
      { id, variant: options.variant, title: options.title, message: options.message, durationMs, paused: false, actionLabel: options.actionLabel },
    ]);
    this.armTimer(id);
    return id;
  }

  private restart(id: number): void {
    const entry = this.entries.get(id);
    const item = this.items().find((i) => i.id === id);
    if (!entry || !item) return;
    this.clearTimer(entry);
    entry.remainingMs = item.durationMs;
    if (!item.paused) this.armTimer(id);
  }

  /** ✕ button, or a forced flush — settles the item and runs its onExpire (a no-op for plain notifications). */
  expireNow(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.settle(id, entry);
    entry.onExpire?.();
  }

  /** The action button (e.g. "Annuler") — settles the item and runs onAction, never onExpire. */
  resolveAction(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.settle(id, entry);
    entry.onAction?.();
  }

  /** Called on mouseenter — freezes this item's countdown so it can't expire while being read. */
  pause(id: number): void {
    const entry = this.entries.get(id);
    if (!entry || !entry.timeoutHandle) return;
    this.clearTimer(entry);
    entry.remainingMs = Math.max(0, entry.remainingMs - (Date.now() - entry.segmentStartedAt));
    this.items.update((list) => list.map((item) => (item.id === id ? { ...item, paused: true } : item)));
  }

  /** Called on mouseleave — resumes the countdown from exactly where pause() left it. */
  resume(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.items.update((list) => list.map((item) => (item.id === id ? { ...item, paused: false } : item)));
    this.armTimer(id);
  }

  /** True while `id` is still on the stack — lets a caller (e.g. UndoToastService.flushAll) know whether it needs settling. */
  has(id: number): boolean {
    return this.entries.has(id);
  }

  private settle(id: number, entry: StackEntry): void {
    this.clearTimer(entry);
    this.entries.delete(id);
    this.items.update((list) => list.filter((item) => item.id !== id));
  }

  private armTimer(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.segmentStartedAt = Date.now();
    this.ngZone.runOutsideAngular(() => {
      entry.timeoutHandle = setTimeout(() => {
        this.ngZone.run(() => this.expireNow(id));
      }, entry.remainingMs);
    });
  }

  private clearTimer(entry: StackEntry): void {
    if (entry.timeoutHandle) {
      clearTimeout(entry.timeoutHandle);
      entry.timeoutHandle = null;
    }
  }
}
