import { Injectable, WritableSignal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { UndoToastService } from '../../shared/ui/undo-toast/undo-toast.service';

export interface ScheduleListDeletionOptions<T> {
  rows: WritableSignal<T[]>;
  match: (row: T) => boolean;
  key: string;
  message: string;
  delete$: () => Observable<unknown>;
  onDeleted?: () => void;
  onError?: (err: unknown) => void;
  durationMs?: number;
}

export interface ScheduleDeletionOptions<T = unknown> {
  key: string;
  message: string;
  delete$: () => Observable<T>;
  onUndo: () => void;
  onDeleted?: (result: T) => void;
  onError?: (err: unknown) => void;
  durationMs?: number;
}

/**
 * Optimistic-removal helper sitting on top of UndoToastService: the real
 * delete$() call is deferred behind the toast's grace window, never fired
 * if the user clicks Annuler. No backend involvement — see
 * shared/ui/undo-toast/undo-toast.service.ts for why this replaced
 * soft-delete + restore().
 */
@Injectable({ providedIn: 'root' })
export class DeferredDeleteService {
  private readonly undoToast = inject(UndoToastService);

  /** For list views: removes the matching row from `rows` immediately, restores it at its original index on undo. */
  scheduleListDeletion<T>(options: ScheduleListDeletionOptions<T>): void {
    const before = options.rows();
    const index = before.findIndex(options.match);
    if (index === -1) {
      return;
    }
    const item = before[index];
    options.rows.set([...before.slice(0, index), ...before.slice(index + 1)]);

    const restore = () => {
      const current = options.rows();
      if (current.some(options.match)) {
        return;
      }
      const at = Math.min(index, current.length);
      options.rows.set([...current.slice(0, at), item, ...current.slice(at)]);
    };

    this.undoToast.showUndo({
      message: options.message,
      key: options.key,
      durationMs: options.durationMs,
      onUndo: restore,
      onExpire: () => {
        options.delete$().subscribe({
          next: () => {
            this.undoToast.clearPending(options.key);
            options.onDeleted?.();
          },
          error: (err) => {
            this.undoToast.clearPending(options.key);
            restore();
            options.onError?.(err);
          },
        });
      },
    });
  }

  /** For detail pages / nested state with no local `rows` array — caller supplies its own onUndo. */
  scheduleDeletion<T = unknown>(options: ScheduleDeletionOptions<T>): number {
    return this.undoToast.showUndo({
      message: options.message,
      key: options.key,
      durationMs: options.durationMs,
      onUndo: options.onUndo,
      onExpire: () => {
        options.delete$().subscribe({
          next: (result) => {
            this.undoToast.clearPending(options.key);
            options.onDeleted?.(result);
          },
          error: (err) => {
            this.undoToast.clearPending(options.key);
            options.onError?.(err);
          },
        });
      },
    });
  }
}
