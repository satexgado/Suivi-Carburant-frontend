import { Component, HostListener, inject } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ConfirmDialogService } from './confirm-dialog.service';

/**
 * Single, app-wide styled replacement for window.confirm() — mounted once in
 * app.html (see PreviewDrawerComponent for the same backdrop/panel/Escape
 * mechanics this is structurally cloned from), driven entirely by
 * ConfirmDialogService's state signal so call sites never need to place
 * <app-confirm-dialog> in their own templates.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [CdkTrapFocus],
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
})
export class ConfirmDialogComponent {
  protected readonly service = inject(ConfirmDialogService);

  protected confirm(): void {
    this.service.resolveWith(true);
  }

  protected cancel(): void {
    this.service.resolveWith(false);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.service.state()) {
      this.cancel();
    }
  }
}
