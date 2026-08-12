import { Component, HostListener, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { OnboardingService } from '../../services/onboarding.service';
import { NetworkStatusService } from '../../services/network-status.service';
import { PORTAL_NAV_ITEMS, NavItem } from '../../config/nav-items';
import { PORTAL_ONBOARDING_STEPS } from '../../config/onboarding-steps';
import { NotificationsBellComponent } from '../notifications-bell/notifications-bell.component';
import { OnboardingTourComponent } from '../../../shared/ui/onboarding-tour/onboarding-tour.component';
import { DsOfflineBadgeComponent } from '../../../design-system/ui/ds-offline-badge/ds-offline-badge.component';
import { DsSyncQueueBadgeComponent } from '../../../design-system/ui/ds-sync-queue-badge/ds-sync-queue-badge.component';

/**
 * Client-portal shell (redesign) — sidebar layout matching the AutoSuivi
 * back-office grammar (logo, nav, user block). Wraps every /portal route.
 */
@Component({
  selector: 'app-portal-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NotificationsBellComponent,
    OnboardingTourComponent,
    DsOfflineBadgeComponent,
    DsSyncQueueBadgeComponent,
  ],
  templateUrl: './portal-shell.component.html',
  styleUrl: './portal-shell.component.scss',
})
export class PortalShellComponent {
  protected readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  protected readonly onboardingService = inject(OnboardingService);
  protected readonly networkStatus = inject(NetworkStatusService);
  protected readonly onboardingSteps = PORTAL_ONBOARDING_STEPS;

  protected readonly currentUser = this.authService.currentUser;
  protected readonly isMobile = signal(this.computeIsMobile());
  protected readonly mobileOpen = signal(false);

  protected readonly navItems = this.computeNavItems();

  @HostListener('window:resize')
  protected onResize(): void {
    this.isMobile.set(this.computeIsMobile());
  }

  protected toggleMobileMenu(): void {
    this.mobileOpen.update((v) => !v);
  }

  protected closeMobileMenu(): void {
    this.mobileOpen.set(false);
  }

  protected logout(): void {
    this.authService.logout().subscribe(() => {
      window.location.href = '/login';
    });
  }

  protected restartTour(): void {
    this.onboardingService.restart().subscribe();
  }

  private computeNavItems(): NavItem[] {
    return PORTAL_NAV_ITEMS.filter((item) => this.canSeeNavItem(item));
  }

  private canSeeNavItem(item: NavItem): boolean {
    if (item.roles?.length && !this.authService.hasRole(item.roles)) {
      return false;
    }
    if (item.permissions?.length && !this.authService.hasAnyPermission(item.permissions)) {
      return false;
    }
    return true;
  }

  private computeIsMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth <= 768;
  }
}
