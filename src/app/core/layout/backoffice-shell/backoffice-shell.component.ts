import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { OnboardingService } from '../../services/onboarding.service';
import { NOTIFICATION_PERMISSIONS } from '../../config/notification-permissions';
import { DemandesService } from '../../../features/achats/demandes/demandes.service';
import { MaterielService } from '../../../features/achats/materiel/materiel.service';
import { RavitaillementBadgeService } from '../../services/ravitaillement-badge.service';
import { Permission } from '../../models/auth/permission.enum';
import { DsConnectivityStatusComponent } from '../../../design-system/ui/ds-connectivity-status/ds-connectivity-status.component';
import { BACKOFFICE_NAV_ITEMS, NAV_SECTION_ICONS, NAV_SECTION_LABELS, NavItem, NavSection } from '../../config/nav-items';
import { canSeeNavItem } from '../../utils/nav-visibility.util';
import { GlobalSearchComponent } from '../global-search/global-search.component';
import { OnboardingTourComponent } from '../../../shared/ui/onboarding-tour/onboarding-tour.component';
import { MessagerieService } from '../../services/messagerie.service';
import { MessagerieBellComponent } from '../messagerie-bell/messagerie-bell.component';
import { NotificationBellComponent } from '../notification-bell/notification-bell.component';
import { OnlineUsersComponent } from '../online-users/online-users.component';
import { ApercuHostComponent } from '../../../features/achats/apercu/apercu-host.component';
import { BACKOFFICE_ONBOARDING_STEPS } from '../../config/onboarding-steps';
import { HelpPanelService } from '../../services/help-panel.service';
import { HelpPanelComponent } from '../../../features/help-center/panel/help-panel.component';
import { environment } from '../../../../environments/environment';

/**
 * Back-office shell — sidebar « variante C »: a thin rail of icons (one per module: the sections of the menu, plus the
 * dashboard and the administration) and, beside it, a panel listing the pages of the module on display. The panel folds away
 * (the rail stays). On a phone the rail and the panel share one drawer. Plus the persistent top bar (search, bell, user menu).
 * The previous layout (variant A, sections in one column) is kept in design/sidebar-variante-a/.
 */
export interface NavModule {
  key: string;
  label: string;
  icon: string;
  items: NavItem[];
}

/** The pages that belong to no module of the rail. */
function sansModule(path: string): boolean {
  return path === '/accueil' || path === '/messages' || path === '/notifications' || path === '/profile' || path === '/aide' || path.startsWith('/aide/');
}

@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [
    HelpPanelComponent,
    NgTemplateOutlet,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    GlobalSearchComponent,
    OnboardingTourComponent,
    DsConnectivityStatusComponent,
    NotificationBellComponent,
    MessagerieBellComponent,
    OnlineUsersComponent,
    ApercuHostComponent,
  ],
  templateUrl: './backoffice-shell.component.html',
  styleUrl: './backoffice-shell.component.scss',
})
export class BackofficeShellComponent {
  protected readonly authService = inject(AuthService);
  protected readonly messagerie = inject(MessagerieService);
  protected readonly themeService = inject(ThemeService);
  protected readonly helpPanel = inject(HelpPanelService);
  protected readonly onboardingService = inject(OnboardingService);
  protected readonly badges = inject(RavitaillementBadgeService);
  protected readonly notificationPermissions = NOTIFICATION_PERMISSIONS;
  protected readonly achats = inject(DemandesService);
  protected readonly materiel = inject(MaterielService);
  protected readonly Permission = Permission;
  protected readonly onboardingSteps = BACKOFFICE_ONBOARDING_STEPS;
  // The /design-system route itself is excluded from production builds (see app.routes.ts) — this just hides the nav link in dev-full-access.
  protected readonly showDesignSystemLink = !environment.production;
  private readonly router = inject(Router);

  // toSignal (not a plain snapshot) so the topbar reflects updates made
  // while the shell is already mounted — e.g. a name change from "Mon profil".
  protected readonly currentUser = toSignal(this.authService.currentUser$);

  protected readonly collapsed = signal(false);
  /** The user unfolded the panel on the Accueil (which shows the rail alone by default). */
  protected readonly accueilUnfolded = signal(false);
  protected readonly isMobile = signal(this.computeIsMobile());
  protected readonly mobileOpen = signal(false);
  protected readonly userMenuOpen = signal(false);

  protected readonly navItems = computed(() => BACKOFFICE_NAV_ITEMS.filter((item) => canSeeNavItem(item, this.authService)));

  protected readonly dashboardNavItem = computed(() => this.navItems().find((item) => item.route === '/accueil'));

  /** The modules of the rail, in the order of NAV_SECTION_LABELS. A module nobody may open (no visible page) is not drawn, so a
   * restricted custom role never sees an empty button. */
  protected readonly railModules = computed<NavModule[]>(() => {
    const items = this.navItems();
    return (Object.keys(NAV_SECTION_LABELS) as NavSection[])
      .map((key) => ({ key, label: NAV_SECTION_LABELS[key], icon: NAV_SECTION_ICONS[key], items: items.filter((item) => item.section === key) }))
      .filter((module) => module.items.length > 0);
  });

  /** Messages sit just before « Analyse » in the rail (at the end of the modules when the account has no Analyse). */
  protected readonly hasAnalyse = computed(() => this.railModules().some((m) => m.key === 'analyse'));

  /** Administration: its sub-pages are the items of the panel (each one keeps its own permission gate). */
  protected readonly adminModule = computed<NavModule | null>(() => {
    const admin = this.navItems().find((item) => item.route === '/admin');
    if (!admin) return null;
    const items = this.visibleChildren(admin);

    return items.length > 0 ? { key: 'admin', label: admin.label, icon: admin.icon, items } : null;
  });

  private readonly allModules = computed<NavModule[]>(() => [...this.railModules(), ...(this.adminModule() ? [this.adminModule()!] : [])]);

  /** The address of the page on display (updated after each navigation). */
  private readonly url = signal(this.router.url);
  /** The module chosen by a click on the rail; forgotten at the next navigation, which then decides again. */
  private readonly picked = signal<string | null>(null);

  /** The module whose panel is shown: the one just clicked, else the one holding the current page, else the first. */
  protected readonly panelKey = computed<string | null>(() => {
    const modules = this.allModules();
    const picked = this.picked();
    if (picked && modules.some((m) => m.key === picked)) return picked;

    const path = this.url().split(/[?#]/)[0];
    let best: { key: string; length: number } | null = null;
    for (const module of modules) {
      for (const item of module.items) {
        const matches = path === item.route || path.startsWith(item.route + '/');
        if (matches && (!best || item.route.length > best.length)) best = { key: module.key, length: item.route.length };
      }
    }
    // On the Accueil (it opens no module) or a page of no module the rail keeps no module lit.
    return best?.key ?? (sansModule(path) ? null : (modules[0]?.key ?? null));
  });

  /** The entry of the menu lit for the current page: the most specific route that matches (« Saisie » of Achats is a sub-route of « Demandes »). */
  protected readonly activeRoute = computed<string | null>(() => {
    const path = this.url().split(/[?#]/)[0];
    let best: string | null = null;
    for (const module of this.allModules()) {
      for (const item of module.items) {
        const matches = path === item.route || path.startsWith(item.route + '/');
        if (matches && (!best || item.route.length > best.length)) best = item.route;
      }
    }
    return best;
  });

  protected readonly panelModule = computed<NavModule | null>(() => {
    const modules = this.allModules();

    return modules.find((m) => m.key === this.panelKey()) ?? modules[0] ?? null;
  });

  /** The Accueil, the Messages, the profile and the help centre open no module: on a computer it has no side panel, the rail alone stays (a card opens on a module's button). */
  protected readonly onAccueil = computed(() => sansModule(this.url().split(/[?#]/)[0]));

  /** The rail alone, without the panel of pages: folded away by the user, or on the Accueil. */
  protected readonly railOnly = computed(() => (this.collapsed() || (this.onAccueil() && !this.accueilUnfolded())) && !this.isMobile());

  protected readonly panelVisible = computed(() => !this.railOnly() && this.panelModule() !== null);

  constructor() {
    // The Messages entry of the rail shows the unread count (polled like the notification bell).
    this.messagerie.refreshNonLus();
    this.messagerie.startPolling(inject(DestroyRef));
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.mobileOpen.set(false);
      this.picked.set(null);
      this.closeFlyout();
      this.url.set(this.router.url);
    });

    if (this.authService.hasPermission(Permission.RavitaillementValidate)) {
      this.badges.refreshPending();
    }
    // « Traitement » badge (module « Achats et matériel »): only for an account that acts on a queue, and re-read after each navigation
    // (an action taken on another screen, or by a colleague, changes it — no polling needed for a count this cheap).
    const actsOnQueue = () =>
      this.authService.hasAnyPermission([Permission.MaterielEstimer, Permission.MaterielValider, Permission.MaterielApprovisionner, Permission.MaterielGerer]);
    // The first read at start-up and the one at the end of the first navigation are the same read: `readOnce` drops the second
    // when it follows the first by less than 2 s (it was sent twice on every page load).
    const readOnce = (read: () => void) => {
      let last = 0;
      return () => {
        const now = Date.now();
        if (now - last < 2000) return;
        last = now;
        read();
      };
    };
    if (actsOnQueue()) {
      const readQueue = readOnce(() => this.achats.refreshCounts());
      readQueue();
      this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => readQueue());
    }
    // « Mon matériel » badge: what is offered to me and waits for my answer.
    if (this.authService.hasAnyPermission([Permission.MaterielDemander, Permission.MaterielEtat])) {
      const readMine = readOnce(() => this.materiel.mon().subscribe({ error: () => undefined }));
      readMine();
      this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => readMine());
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

  protected badgeCount(item: NavItem): number {
    switch (item.badgeKey) {
      case 'pending':
        return this.badges.pendingCount();
      case 'anomalies':
        return this.badges.anomalyCount();
      case 'unlinked':
        return this.badges.unlinkedCount();
      case 'traitement':
        return this.achats.traitementCount();
      case 'materiel':
        return this.materiel.aRepondre();
      default:
        return 0;
    }
  }

  protected visibleChildren(item: NavItem): NavItem[] {
    return (item.children ?? []).filter((child) => canSeeNavItem(child, this.authService));
  }

  protected toggleCollapsed(): void {
    if (this.onAccueil()) {
      this.accueilUnfolded.update((v) => !v);
      this.collapsed.set(false);
    } else {
      this.collapsed.update((v) => !v);
    }
    this.closeFlyout();
  }

  /** A click on a rail button shows the panel of that module (and unfolds it when it was folded away). */
  protected selectModule(key: string): void {
    this.picked.set(key);
    this.collapsed.set(false);
  }

  private hoverTimer: ReturnType<typeof setTimeout> | null = null;
  private flyoutCloseTimer: ReturnType<typeof setTimeout> | null = null;

  /** Hover/focus card of the folded rail (module title, counters, its pages) - outside the <aside>, which clips its overflow.
   * `top` is a viewport coordinate. */
  protected readonly flyout = signal<{ module: NavModule; top: number } | null>(null);

  protected readonly railMode = computed(() => this.railOnly());

  protected railActive(key: string): boolean {
    return this.panelKey() === key;
  }

  /** Pointing at (or tabbing onto) a rail button: the folded rail opens the card of that module; the unfolded one shows its panel
   * after a short pause, so no second click is needed to change page. */
  protected hoverModule(module: NavModule, event: Event): void {
    this.cancelHover();
    if (this.isMobile()) return;
    if (this.railMode()) {
      this.openFlyout(module, event);
      return;
    }
    this.hoverTimer = setTimeout(() => this.picked.set(module.key), 90);
  }

  protected cancelHover(): void {
    if (this.hoverTimer) {
      clearTimeout(this.hoverTimer);
      this.hoverTimer = null;
    }
  }

  /** Click/Enter on a rail button: folded rail -> open the card and move keyboard focus into it (it sits outside the rail's tab order). */
  protected onModuleClick(module: NavModule, event: Event): void {
    if (this.railMode()) {
      this.openFlyout(module, event);
      setTimeout(() => document.querySelector<HTMLElement>('.sidebar-flyout a')?.focus());
      return;
    }
    this.selectModule(module.key);
  }

  protected openFlyout(module: NavModule, event: Event): void {
    this.cancelCloseFlyout();
    const row = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const estimatedHeight = 64 + module.items.length * 42;
    const top = Math.max(8, Math.min(row.top, window.innerHeight - estimatedHeight - 8));
    this.flyout.set({ module, top });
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

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closeFlyout();
  }

  /** The pending counters of a module, for the dot on its rail button — red when one of them is an anomaly count. */
  protected moduleBadge(module: NavModule): { count: number; danger: boolean } | null {
    const count = module.items.reduce((sum, item) => sum + this.badgeCount(item), 0);
    if (count === 0) return null;

    return { count, danger: module.items.some((item) => item.badgeKey === 'anomalies' && this.badgeCount(item) > 0) };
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
