import { Component, DestroyRef, ElementRef, HostListener, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { NotificationCenterService } from '../../services/notification-center.service';
import { AppNotification } from '../../models/notification.model';
import { AuthService } from '../../services/auth.service';
import { Permission } from '../../models/auth/permission.enum';

/**
 * Topbar bell — unread badge + dropdown list (see plan §C). Mirrors the
 * hand-rolled "signal open + HostListener(document:click)/(keydown.escape)"
 * idiom of ds-dropdown-menu, but with its own bell+badge trigger since that
 * component only offers kebab/labeled triggers.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [DatePipe, RouterLink],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.scss',
})
export class NotificationBellComponent implements OnInit {
  private readonly elementRef = inject(ElementRef);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authService = inject(AuthService);
  protected readonly center = inject(NotificationCenterService);

  protected readonly open = signal(false);

  ngOnInit(): void {
    this.center.refreshUnreadCount();
    this.center.startPolling(this.destroyRef);
  }

  protected toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) {
      this.center.loadList();
    }
  }

  protected selectNotification(notification: AppNotification): void {
    this.open.set(false);
    if (!notification.readAt) {
      this.center.markRead(notification.id);
    }
    // A notification may carry its own route (module « Achats et matériel »).
    if (notification.data.route) {
      this.router.navigateByUrl(notification.data.route);
      return;
    }
    // A saisie-only account receives notifications about its own demandes but cannot open the detail page.
    if (this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate])) {
      this.router.navigate(['/demandes', notification.data.demandeId]);
    }
  }

  protected markAllRead(): void {
    this.center.markAllRead();
  }

  protected closePanel(): void {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}
