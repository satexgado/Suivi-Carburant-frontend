import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NotificationStackService } from '../notification-stack/notification-stack.service';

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

/**
 * "Undo" toasts (audit v2, F5) — pushed into the shared NotificationStackService (variant
 * 'action') instead of rendering their own, separately-positioned stack, but this service's
 * own public API is unchanged: none of its 8 call sites (validation.component.ts,
 * chauffeur-list/vehicle-list/document-type-list/fichier-list/role-list.component.ts,
 * auth.service.ts, deferred-delete.service.ts) needed to change for this migration. This
 * does NOT sit on top of soft-delete: showUndo() holds the real action (onExpire) hostage
 * behind a timer instead of offering to reverse something already done. undo() cancels it
 * (no HTTP ever sent); letting the timer run — or hitting the toast's dismiss button, which
 * now means "do it now" — fires onExpire.
 */
@Injectable({ providedIn: 'root' })
export class UndoToastService {
  private readonly stack = inject(NotificationStackService);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly activeIds = new Set<number>();
  private readonly pendingKeys = new Set<string>();
  private readonly keyById = new Map<number, string>();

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
    if (options.key) {
      this.pendingKeys.add(options.key);
    }
    const id = this.stack.push({
      variant: 'action',
      message: options.message,
      actionLabel: 'Annuler',
      durationMs: options.durationMs ?? 6000,
      onAction: options.onUndo,
      onExpire: () => {
        this.settleKey(id);
        options.onExpire();
      },
    });
    this.activeIds.add(id);
    if (options.key) {
      this.keyById.set(id, options.key);
    }
    return id;
  }

  /** Called by the toast's "Annuler" button — cancels the pending action, no HTTP ever sent. */
  undo(id: number): void {
    if (!this.activeIds.has(id)) return;
    this.settleKey(id);
    this.stack.resolveAction(id);
  }

  /** Forces immediate expiry — runs onExpire right now. Used by the toast's dismiss (✕) button and flushAll(). */
  commit(id: number): void {
    if (!this.activeIds.has(id)) return;
    this.stack.expireNow(id);
  }

  /** Called on mouseenter — freezes this toast's countdown so it can't expire while being read. */
  pause(id: number): void {
    this.stack.pause(id);
  }

  /** Called on mouseleave — resumes the countdown from exactly where pause() left it. */
  resume(id: number): void {
    this.stack.resume(id);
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
    for (const id of Array.from(this.activeIds)) {
      this.commit(id);
    }
  }

  private settleKey(id: number): void {
    this.activeIds.delete(id);
    const key = this.keyById.get(id);
    if (key) {
      this.pendingKeys.delete(key);
      this.keyById.delete(id);
    }
  }
}
