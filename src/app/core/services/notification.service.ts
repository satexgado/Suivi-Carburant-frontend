import { Injectable } from '@angular/core';
import { ToastrService } from 'ngx-toastr';

/** Centralized toast notifications — keeps ngx-toastr out of feature code. */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  constructor(private toastr: ToastrService) {}

  success(message: string, title = 'Succès'): void {
    this.toastr.success(message, title);
  }

  error(message: string, title = 'Erreur'): void {
    this.toastr.error(message, title);
  }

  warning(message: string, title = 'Attention'): void {
    this.toastr.warning(message, title);
  }

  info(message: string, title = 'Information'): void {
    this.toastr.info(message, title);
  }
}
