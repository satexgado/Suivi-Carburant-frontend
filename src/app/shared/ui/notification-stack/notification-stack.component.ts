import { Component, inject } from '@angular/core';
import { NotificationStackService, NotificationVariant } from './notification-stack.service';

const VARIANT_ICON: Record<NotificationVariant, string> = {
  success: 'fas fa-check-circle',
  error: 'fas fa-exclamation-circle',
  warning: 'fas fa-exclamation-triangle',
  info: 'fas fa-info-circle',
  action: 'fas fa-info-circle',
};

/**
 * Single, app-wide notification stack (audit v2, F5) — mounted once in app.html, driven
 * entirely by NotificationStackService's items signal, same single-instance pattern as
 * ConfirmDialogComponent/the old UndoToastComponent it replaces.
 */
@Component({
  selector: 'app-notification-stack',
  imports: [],
  templateUrl: './notification-stack.component.html',
  styleUrl: './notification-stack.component.scss',
})
export class NotificationStackComponent {
  protected readonly service = inject(NotificationStackService);
  protected readonly variantIcon = VARIANT_ICON;

  protected resolveAction(id: number): void {
    this.service.resolveAction(id);
  }

  /** Dismiss (✕) — for an 'action' item this means "do it now" (see NotificationStackService.expireNow). */
  protected dismiss(id: number): void {
    this.service.expireNow(id);
  }

  protected onMouseEnter(id: number): void {
    this.service.pause(id);
  }

  protected onMouseLeave(id: number): void {
    this.service.resume(id);
  }
}
