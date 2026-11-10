import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { OnboardingService } from '../../services/onboarding.service';
import { RavitaillementBadgeService } from '../../services/ravitaillement-badge.service';
import { Permission } from '../../models/auth/permission.enum';
import { DsConnectivityStatusComponent } from '../../../design-system/ui/ds-connectivity-status/ds-connectivity-status.component';
import { BACKOFFICE_NAV_ITEMS, NAV_SECTION_LABELS, NavItem, NavSection } from '../../config/nav-items';
import { canSeeNavItem } from '../../utils/nav-visibility.util';
import { GlobalSearchComponent } from '../global-search/global-search.component';
import { OnboardingTourComponent } from '../../../shared/ui/onboarding-tour/onboarding-tour.component';
import { NotificationBellComponent } from '../notification-bell/notification-bell.component';
import { OnlineUsersComponent } from '../online-users/online-users.component';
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
    NgTemplateOutlet,
    GlobalSearchComponent,
    OnboardingTourComponent,
    DsConnectivityStatusComponent,
    NotificationBellComponent,
    OnlineUsersComponent,
  ],
  templateUrl: './backoffice-shell.component.html',
  styleUrl: './backoffice-shell.component.scss',
})
export class BackofficeShellComponent {
  protected readonly authService = inject(AuthService);
  protected readonly themeService = inject(ThemeService);
  protected readonly onboardingService = inject(OnboardingService);
  protected readonly badges = inject(RavitaillementBadgeService);
  protected readonly Permission = Permission;
  protected readonly onboardingSteps = BACKOFFICE_ONBOARDING_STEPS;
  // The /design-system route itself is excluded from production builds (see app.routes.ts) — this just hides the nav link in dev-full-access.
  protected readonly showDesignSystemLink = !environment.production;
  private readonly router = inject(Router);

  // toSignal (not a plain snapshot) so the topbar reflects updates made
  // while the shell is already mounted — e.g. a name change from "Mon profil".
  protected readonly currentUser = toSignal(this.authService.currentUser$);

  protected readonly collapsed = signal(false);
  protected readonly isMobile = signal(this.computeIsMobile());
  protected readonly mobileOpen = signal(false);
  protected readonly userMenuOpen = signal(false);
  /** Administration section — collapsed by default (audit N1), session-only state. */
  protected readonly adminExpanded = signal(false);

  /** Icon-only rail on desktop — the only mode where the hover card replaces the labels. */
  protected readonly railMode = computed(() => this.collapsed() && !this.isMobile());

  /** Hover/focus card of the collapsed rail (title, badge, Administration sub-pages) — rendered
   * outside the <aside> because .sidebar clips its overflow. `top` is a viewport coordinate. */
  protected readonly flyout = signal<{ item: NavItem; top: number } | null>(null);
  private flyoutCloseTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly navItems = computed(() => BACKOFFICE_NAV_ITEMS.filter((item) => canSeeNavItem(item, this.authService)));

  /** Groups navItems() by NavItem.section (audit N1) — items with no section (Tableau de
   * bord, Administration) render outside this, at their own position in the template.
   * Empty groups are skipped so a restricted custom role never shows a header with
   * nothing under it. */
  protected readonly groupedNavItems = computed<{ key: NavSection; label: string; items: NavItem[] }[]>(() => {
    const items = this.navItems();
    return (Object.keys(NAV_SECTION_LABELS) as NavSection[])
      .map((key) => ({ key, label: NAV_SECTION_LABELS[key], items: items.filter((item) => item.section === key) }))
      .filter((group) => group.items.length > 0);
  });

  protected readonly dashboardNavItem = computed(() => this.navItems().find((item) => item.route === '/dashboard'));
  protected readonly adminNavItem = computed(() => this.navItems().find((item) => item.route === '/admin'));

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.mobileOpen.set(false);
      this.closeFlyout();
    });

    if (this.authService.hasPermission(Permission.RavitaillementValidate)) {
      this.badges.refreshPending();
    }
    if (this.authService.hasPermission(Permission.AnomaliesRead)) {
      this.badges.refreshAnomalies();
    }
    // "À régulariser" badge — the underlying /demandes-carburant call requires
    // RavitaillementRead/Validate (see DemandeCarburantController::index()), a permission
    // distinct from VehiclesWrite/ChauffeursManage that gates this nav item's visibility.
    if (this.authService.hasPermission(Permission.VehiclesWrite) || this.authService.hasPermission(Permission.ChauffeursManage)) {
      this.badges.refreshUnlinked();
    }
  }

  @HostListener('window:resize')
  protected onResize(): void {
    const mobile = this.computeIsMobile();
    this.isMobile.set(mobile);
    if (!mobile) {
      this.mobileOpen.set(false);
    } else {
      this.closeFlyout();
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closeFlyout();
  }

  /** Opens the card next to the hovered/focused rail row; no-op unless the rail is collapsed. */
  protected openFlyout(item: NavItem, event: Event): void {
    if (!this.railMode()) {
      return;
    }
    this.cancelCloseFlyout();
    const row = (event.currentTarget as HTMLElement).getBoundingClientRect();
    // Administration lists up to ~10 rows (≈ 40px each, measured live) — keep the whole card inside the viewport.
    const estimatedHeight = 64 + this.visibleChildren(item).length * 42;
    const top = Math.max(8, Math.min(row.top, window.innerHeight - estimatedHeight - 8));
    this.flyout.set({ item, top });
  }

  /** Click/Enter on a rail row: open its card and move keyboard focus into it, so the
   * Administration sub-pages stay reachable without a mouse (the card sits outside the rail's tab order). */
  protected openFlyoutAndFocus(item: NavItem, event: Event): void {
    this.openFlyout(item, event);
    setTimeout(() => document.querySelector<HTMLElement>('.sidebar-flyout a')?.focus());
  }

  protected scheduleCloseFlyout(): void {
    this.cancelCloseFlyout();
    this.flyoutCloseTimer = setTimeout(() => this.flyout.set(null), 150);
  }

  protected cancelCloseFlyout(): void {
    if (this.flyoutCloseTimer) {
      clearTimeout(this.flyoutCloseTimer);
      this.flyoutCloseTimer = null;
    }
  }

  protected closeFlyout(): void {
    this.cancelCloseFlyout();
    this.flyout.set(null);
  }

  protected badgeCount(item: NavItem): number {
    switch (item.badgeKey) {
      case 'pending':
        return this.badges.pendingCount();
      case 'anomalies':
        return this.badges.anomalyCount();
      case 'unlinked':
        return this.badges.unlinkedCount();
      default:
        return 0;
    }
  }

  protected visibleChildren(item: NavItem): NavItem[] {
    return (item.children ?? []).filter((child) => canSeeNavItem(child, this.authService));
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((v) => !v);
    this.closeFlyout();
  }

  protected toggleAdminExpanded(): void {
    this.adminExpanded.update((v) => !v);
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
}
