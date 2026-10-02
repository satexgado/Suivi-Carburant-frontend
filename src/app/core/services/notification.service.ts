import { Injectable, inject } from '@angular/core';
import { NotificationStackService } from '../../shared/ui/notification-stack/notification-stack.service';

/** Centralized toast notifications — keeps NotificationStackService out of feature code
 * (audit v2, F5 — replaces ngx-toastr, now sharing the one stack UndoToastService also
 * pushes into instead of rendering its own, separately-positioned toasts). */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly stack = inject(NotificationStackService);

  success(message: string, title = 'Succès'): void {
    this.stack.push({ variant: 'success', message, title });
  }

  error(message: string, title = 'Erreur'): void {
    this.stack.push({ variant: 'error', message, title });
  }

  warning(message: string, title = 'Attention'): void {
    this.stack.push({ variant: 'warning', message, title });
  }

  info(message: string, title = 'Information'): void {
    this.stack.push({ variant: 'info', message, title });
  }
}
