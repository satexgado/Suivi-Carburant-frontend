import { Injectable, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ConfirmState extends Required<ConfirmDialogOptions> {
  resolve: Subject<boolean>;
}

/**
 * Global, single-instance replacement for window.confirm(): call
 * confirm(options).subscribe(confirmed => ...) from a (click) handler exactly
 * where window.confirm(...) used to sit — no async/await conversion needed,
 * it stays an Observable to match the rest of the app's RxJS style. Only one
 * ConfirmDialogComponent is mounted app-wide (in app.html), driven by this
 * service's state signal, the same way ngx-toastr has a single container.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  readonly state = signal<ConfirmState | null>(null);

  confirm(options: ConfirmDialogOptions): Observable<boolean> {
    const resolve = new Subject<boolean>();
    this.state.set({
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel ?? 'Confirmer',
      cancelLabel: options.cancelLabel ?? 'Annuler',
      danger: options.danger ?? false,
      resolve,
    });
    return resolve.asObservable();
  }

  /** Called by ConfirmDialogComponent when the user picks confirm/cancel/Escape/backdrop. */
  resolveWith(value: boolean): void {
    this.state()?.resolve.next(value);
    this.state()?.resolve.complete();
    this.state.set(null);
  }
}
