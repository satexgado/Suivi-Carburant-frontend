import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet, ActivatedRoute } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { OnboardingService } from '../../services/onboarding.service';
import { NetworkStatusService } from '../../services/network-status.service';
import { RavitaillementBadgeService } from '../../services/ravitaillement-badge.service';
import { Permission } from '../../models/auth/permission.enum';
import { DsOfflineBadgeComponent } from '../../../design-system/ui/ds-offline-badge/ds-offline-badge.component';
import { BACKOFFICE_NAV_ITEMS, NavItem } from '../../config/nav-items';
import { canSeeNavItem } from '../../utils/nav-visibility.util';
import { AppRouteData } from '../../config/route-data.types';
import { GlobalSearchComponent } from '../global-search/global-search.component';
import { OnboardingTourComponent } from '../../../shared/ui/onboarding-tour/onboarding-tour.component';
import { NotificationBellComponent } from '../notification-bell/notification-bell.component';
import { BACKOFFICE_ONBOARDING_STEPS } from '../../config/onboarding-steps';
import { environment } from '../../../../environments/environment';

/**
 * AutoSuivi back-office shell (redesign) — dark persistent sidebar
 * collapsible to an icon-only rail, plus a persistent desktop top bar
 * (breadcrumb, search, user menu). Wraps every backoffice route. The legacy
 * JCI-activities shell (features/layout/sidebar) is a separate component
 * tree entirely and is unaffected by this one.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    GlobalSearchComponent,
    OnboardingTourComponent,
    DsOfflineBadgeComponent,
    NotificationBellComponent,
  ],
  templateUrl: './backoffice-shell.component.html',
  styleUrl: './backoffice-shell.component.scss',
})
export class BackofficeShellComponent {
  protected readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  protected readonly onboardingService = inject(OnboardingService);
  protected readonly networkStatus = inject(NetworkStatusService);
  protected readonly badges = inject(RavitaillementBadgeService);
  protected readonly Permission = Permission;
  protected readonly onboardingSteps = BACKOFFICE_ONBOARDING_STEPS;
  // The /design-system route itself is excluded from production builds (see app.routes.ts) — this just hides the nav link in dev-full-access.
  protected readonly showDesignSystemLink = !environment.production;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  // toSignal (not a plain snapshot) so the topbar reflects updates made
  // while the shell is already mounted — e.g. a name change from "Mon profil".
  protected readonly currentUser = toSignal(this.authService.currentUser$);

  protected readonly collapsed = signal(false);
  protected readonly isMobile = signal(this.computeIsMobile());
  protected readonly mobileOpen = signal(false);
  protected readonly userMenuOpen = signal(false);

  protected readonly breadcrumb = signal(this.computeBreadcrumb());

  protected readonly navItems = computed(() => BACKOFFICE_NAV_ITEMS.filter((item) => canSeeNavItem(item, this.authService)));

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.breadcrumb.set(this.computeBreadcrumb());
      this.mobileOpen.set(false);
    });

    if (this.authService.hasPermission(Permission.RavitaillementValidate)) {
      this.badges.refreshPending();
    }
    if (this.authService.hasPermission(Permission.AnomaliesRead)) {
      this.badges.refreshAnomalies();
    }
  }

  @HostListener('window:resize')
  protected onResize(): void {
    const mobile = this.computeIsMobile();
    this.isMobile.set(mobile);
    if (!mobile) {
      this.mobileOpen.set(false);
    }
  }

  protected visibleChildren(item: NavItem): NavItem[] {
    return (item.children ?? []).filter((child) => canSeeNavItem(child, this.authService));
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
  }

  protected toggleMobileMenu(): void {
    this.mobileOpen.update((v) => !v);
  }

  protected closeMobileMenu(): void {
    this.mobileOpen.set(false);
  }

  protected toggleUserMenu(): void {
    this.userMenuOpen.update((v) => !v);
  }

  protected restartTour(): void {
    this.userMenuOpen.set(false);
    this.onboardingService.restart().subscribe();
  }

  protected logout(): void {
    this.authService.logout().subscribe(() => {
      window.location.href = '/login';
    });
  }

  private computeIsMobile(): boolean {
    return typeof window !== 'undefined' && window.innerWidth <= 768;
  }

  private computeBreadcrumb(): string {
    let deepest = this.route.snapshot;
    while (deepest.firstChild) {
      deepest = deepest.firstChild;
    }
    const title = (deepest.data as AppRouteData)?.title;
    return title ?? '';
  }
}
