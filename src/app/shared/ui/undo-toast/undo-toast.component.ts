import { Component, inject } from '@angular/core';
import { UndoToastService } from './undo-toast.service';

/**
 * Single, app-wide "Undo" toast stack — mounted once in app.html, driven
 * entirely by UndoToastService's toasts signal so call sites never place
 * <app-undo-toast> in their own templates (see ConfirmDialogComponent for
 * the identical single-instance pattern). Renders zero or more stacked
 * toasts, one per pending deferred deletion.
 */
@Component({
  selector: 'app-undo-toast',
  imports: [],
  templateUrl: './undo-toast.component.html',
  styleUrl: './undo-toast.component.scss',
})
export class UndoToastComponent {
  protected readonly service = inject(UndoToastService);

  protected undo(id: number): void {
    this.service.undo(id);
  }

  /** Dismiss (✕) now means "do it now" — the pending action isn't reversible past this point. */
  protected commitNow(id: number): void {
    this.service.commit(id);
  }

  protected onMouseEnter(id: number): void {
    this.service.pause(id);
  }

  protected onMouseLeave(id: number): void {
    this.service.resume(id);
  }
}
