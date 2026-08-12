import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { User } from '../models/auth/user.model';
import { Permission } from '../models/auth/permission.enum';
import { environment } from '../../../environments/environment';

/** Picker-facing grouping only (for "Widgets disponibles") — unrelated to `category` below, which is a layout hint. */
export type DashboardWidgetGroup = 'indicateurs' | 'suivi-dossiers' | 'autres';

export const DASHBOARD_WIDGET_GROUP_LABELS: Record<DashboardWidgetGroup, string> = {
  indicateurs: 'Indicateurs clés',
  'suivi-dossiers': 'Suivi des dossiers',
  autres: 'Autres',
};

export interface DashboardWidgetMeta {
  key: string;
  label: string;
  /** Layout hint: 'kpi' widgets are packed into a shared row, 'section' widgets are full-width. */
  category: 'kpi' | 'section';
  /** Picker grouping in "Widgets disponibles" — see DASHBOARD_WIDGET_GROUP_LABELS. */
  group: DashboardWidgetGroup;
  /** One-sentence explanation shown via the "?" help-tooltip next to the widget in the picker. */
  description: string;
  /** Admin module's sole gate — see AuthService.isFullAccess. Omitted for widgets visible to everyone with dashboard access. */
  requiresFullAccess?: boolean;
  /** Finer-grained gate than requiresFullAccess — same convention as the backend's own
   * requiredPermissions[] on DimensionDefinition/MetricDefinition/ReportColumn. Checked via
   * AuthService.hasPermission(), independent of (and can combine with) requiresFullAccess. */
  requiredPermission?: Permission;
  /** Pre-selected on first load and after "Réinitialiser". Everything else is opt-in via "Widgets disponibles". */
  defaultEnabled?: boolean;
}

/**
 * Every widget the dashboard's widget builder can show. DashboardComponent itself
 * was removed with the immatriculation domain (see plan step 1) — this catalog and
 * the "pin to dashboard" toggle on the Statistics page (still using this service)
 * are legacy Dossier/Client-typed content with no dashboard left to render them.
 * TODO: rebuild for the ravitaillement domain, or drop entirely, alongside the
 * Statistics module rebuild (plan §10).
 */
export const DASHBOARD_WIDGET_CATALOG: DashboardWidgetMeta[] = [
  {
    key: 'kpi-dossiers',
    label: 'Dossiers actifs',
    category: 'kpi',
    group: 'indicateurs',
    description: "Affiche le nombre de dossiers actuellement actifs, avec l'évolution par rapport au mois dernier.",
    defaultEnabled: true,
  },
  {
    key: 'kpi-clients',
    label: 'Clients',
    category: 'kpi',
    group: 'indicateurs',
    description: 'Affiche le nombre total de clients et ceux ajoutés ce mois-ci.',
    defaultEnabled: true,
  },
  {
    key: 'kpi-vehicules',
    label: 'Véhicules',
    category: 'kpi',
    group: 'indicateurs',
    description: 'Affiche le nombre total de véhicules enregistrés, tous propriétaires confondus.',
    defaultEnabled: true,
  },
  {
    key: 'statusChart',
    label: 'Dossiers par statut',
    category: 'section',
    group: 'suivi-dossiers',
    description: 'Répartit les dossiers par étape (brouillon, en cours, finalisé...) pour repérer un goulot d\'étranglement en un coup d\'œil.',
    defaultEnabled: true,
  },
  {
    key: 'priorityList',
    label: 'À traiter en priorité',
    category: 'section',
    group: 'suivi-dossiers',
    description: "Liste les dossiers en attente d'action depuis le plus longtemps, à traiter en priorité.",
    defaultEnabled: true,
  },
  {
    key: 'todayActions',
    label: "À traiter aujourd'hui",
    category: 'section',
    group: 'suivi-dossiers',
    description: 'Regroupe les dossiers bloqués, les tarifs à revoir et les documents manquants qui demandent une action aujourd\'hui.',
  },
  {
    key: 'recentItems',
    label: "Reprendre où j'en étais",
    category: 'section',
    group: 'autres',
    description: 'Retrouve rapidement les derniers dossiers et clients consultés.',
  },
  {
    key: 'dossierVolume',
    label: 'Volume de dossiers',
    category: 'section',
    group: 'autres',
    description: 'Trace le volume de nouveaux dossiers créés sur les 14 derniers jours.',
  },
  {
    key: 'agentWorkload',
    label: 'Charge par agent',
    category: 'section',
    group: 'autres',
    description: 'Compare le nombre de dossiers en cours géré par chaque agent.',
    requiresFullAccess: true,
  },
];

/**
 * Dashboard widget layout — server-persisted per user (PATCH /api/user/workspace-preferences),
 * same precedent as OnboardingService, so it follows the user across devices instead of living
 * in localStorage (which used to be shared across every account on the same browser).
 */
@Injectable({ providedIn: 'root' })
export class WorkspaceProfileService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = environment.apiUrl;

  private readonly currentUser = toSignal(this.authService.currentUser$);
  private readonly prefs = computed(() => this.currentUser()?.workspacePreferences ?? null);

  readonly dashboardLayout = computed(() => this.prefs()?.dashboardLayout ?? null);

  /**
   * Set synchronously by updateWidgets()/resetDashboardLayout() before their PATCH is even
   * enqueued, cleared once that request's response is applied. Two "Ajouter" clicks fired
   * back-to-back both call in on the same tick — reading this first (instead of the last
   * server-confirmed `dashboardLayout`) makes effectiveWidgets() reflect the just-requested
   * state immediately, so the second call's payload is built on top of the first's, not on
   * stale pre-save data.
   */
  private readonly optimisticWidgets = signal<string[] | null>(null);

  /**
   * Every updateWidgets()/resetDashboardLayout() PATCH is appended here rather than fired
   * directly — the optimistic array above only fixes what each request's payload contains,
   * not what order their responses land in. Two concurrent PATCHes to the same endpoint can
   * resolve out of order over the network; whichever response arrives last unconditionally
   * overwrites `currentUser`, so an in-flight-but-earlier request finishing after a later one
   * would silently revert it. Chaining through this promise makes every PATCH wait for the
   * previous one's response before firing, so responses always land in request order.
   */
  private requestChain: Promise<void> = Promise.resolve();

  /** Falls back to the default widget set until the user manually customizes the widget builder at least once. */
  readonly effectiveWidgets = computed(() => this.optimisticWidgets() ?? this.dashboardLayout()?.widgets ?? this.defaultWidgetOrder());

  /** Widgets shown on first load and after "Réinitialiser" — everything else is opt-in only via "Widgets disponibles".
   * Full-access-only widgets (e.g. "Charge par agent") are excluded entirely for other roles, not just hidden. */
  defaultWidgetOrder(): string[] {
    return DASHBOARD_WIDGET_CATALOG.filter(
      (w) =>
        w.defaultEnabled &&
        (!w.requiresFullAccess || this.authService.isFullAccess) &&
        (!w.requiredPermission || this.authService.hasPermission(w.requiredPermission))
    ).map((w) => w.key);
  }

  updateWidgets(widgets: string[]): Observable<User> {
    this.optimisticWidgets.set(widgets);
    return this.enqueuePatch({ widgets });
  }

  resetDashboardLayout(): Observable<User> {
    this.optimisticWidgets.set(this.defaultWidgetOrder());
    return this.enqueuePatch(null);
  }

  /** Queues a PATCH behind whatever's already in flight — see requestChain above. */
  private enqueuePatch(dashboardLayout: { widgets: string[] } | null): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.requestChain = this.requestChain.then(
        () =>
          new Promise<void>((resolveTurn) => {
            this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { dashboardLayout }).subscribe({
              next: (user) => {
                this.authService.setCurrentUser(user);
                this.optimisticWidgets.set(null);
                subscriber.next(user);
              },
              error: (error) => {
                this.optimisticWidgets.set(null);
                subscriber.error(error);
                resolveTurn();
              },
              complete: () => {
                subscriber.complete();
                resolveTurn();
              },
            });
          })
      );
    });
  }
}
