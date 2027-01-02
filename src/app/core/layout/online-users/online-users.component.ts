import { Component, DestroyRef, ElementRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';
import { AuthService } from '../../services/auth.service';
import { OnlineUsersService } from '../../services/online-users.service';
import { relativeTime } from '../../utils/relative-time.util';

/**
 * Topbar pill « N en ligne » and the small list behind it (administrators only: the shell does not even create it for another
 * account, so no request is sent and no 403 can toast). Same hand-rolled idiom as the notification bell: a signal for the open
 * state, closed by a click outside or Escape. The data is the service's; the list is refreshed when it opens, then every 30 s.
 */
@Component({
  selector: 'app-online-users',
  imports: [DsAvatarComponent, RouterLink],
  templateUrl: './online-users.component.html',
  styleUrl: './online-users.component.scss',
})
export class OnlineUsersComponent implements OnInit {
  private readonly elementRef = inject(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authService = inject(AuthService);
  protected readonly online = inject(OnlineUsersService);

  protected readonly open = signal(false);

  protected readonly selfId = computed(() => this.authService.currentUser?.id ?? null);

  /** What the trigger says to assistive technology: the figure and what it counts. */
  protected readonly triggerLabel = computed(() => {
    if (!this.online.loaded()) {
      return 'Utilisateurs en ligne';
    }
    const count = this.online.count();
    // Starts with the text the button shows (« 1 en ligne »): a voice command says what it reads (WCAG 2.5.3).
    return `${count} en ligne (utilisateurs connectés)`;
  });

  ngOnInit(): void {
    this.online.refresh();
    this.online.startPolling(this.destroyRef);
  }

  protected toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) {
      this.online.refresh();
    }
  }

  protected since(iso: string | null): string {
    return relativeTime(iso);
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
