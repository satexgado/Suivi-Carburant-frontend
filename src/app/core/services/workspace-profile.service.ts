import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { User } from '../models/auth/user.model';
import { Permission } from '../models/auth/permission.enum';
import { DemandeMaterielSavedView } from '../models/achats/demande-materiel.model';
import { HistoriqueSavedView } from '../models/ravitaillement/demande-carburant.model';
import { SavedExportTemplate } from '../models/ravitaillement/export-ravitaillement.model';
import { environment } from '../../../environments/environment';

/** Picker-facing grouping only (for "Widgets disponibles") — unrelated to `category` below, which is a layout hint. */
export type DashboardWidgetGroup = 'a-faire' | 'indicateurs' | 'suivi' | 'autres';

export const DASHBOARD_WIDGET_GROUP_LABELS: Record<DashboardWidgetGroup, string> = {
  'a-faire': 'À faire',
  indicateurs: 'Indicateurs clés',
  suivi: 'Suivi et activité',
  autres: 'Autres',
};

export interface DashboardWidgetMeta {
  key: string;
  label: string;
  /** Font Awesome class — shown on the KPI tile itself and on every row of the "Personnaliser" drawer (same vocabulary for both). */
  icon: string;
  /** Layout hint: 'todo' widgets are the tiles of the "À faire" banner, 'kpi' widgets are packed into a shared row, 'section' widgets are full-width. */
  category: 'todo' | 'kpi' | 'section';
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
  /** Same gate, any-of form: visible if the user holds AT LEAST ONE of these (e.g. "À régulariser" = vehicles:write OR chauffeurs:manage). Checked in addition to requiredPermission. */
  requiredAnyPermission?: Permission[];
  /** Pre-selected on first load and after "Réinitialiser". Everything else is opt-in via "Widgets disponibles". */
  defaultEnabled?: boolean;
  /** Excluded from the default set for a "pure submitter" profile — RavitaillementWrite held,
   * but none of RavitaillementValidate/AnomaliesRead/full-access (a technicien-shaped
   * permission set, detected by permission rather than role name so any equivalently-shaped
   * custom role gets the same tailored defaults). Fleet-management/budget widgets, not part
   * of a submitter's daily task — still fully toggleable via "Personnaliser", this only
   * changes what shows up unprompted. See WorkspaceProfileService.defaultWidgetOrder(). */
  demoteForSubmitters?: boolean;
  /** Same idea for a "pure validator" (RavitaillementValidate held, no RavitaillementWrite, not
   * full-access): widgets that repeat another one (the "À faire" tile already shows the pending
   * count) or track submissions this profile never makes. Toggleable via "Personnaliser". */
  demoteForValidators?: boolean;
}

/**
 * Every static widget the dashboard's widget builder can show, plus dynamic `report:{id}`
 * widgets (validated separately, see AuthController::updateWorkspacePreferences). Rebuilt
 * for the ravitaillement domain (plan §Lot 3/B3) — the previous catalog was legacy
 * Dossier/Client-typed content left over from the removed immatriculation domain, with no
 * dashboard ever built to render it.
 */
export const DASHBOARD_WIDGET_CATALOG: DashboardWidgetMeta[] = [
  // ---- "À faire" banner tiles — the actionable queues, one tile each. They used to be hard-coded
  // in the dashboard (not customizable); now regular widgets, shown in the banner above the KPIs.
  {
    key: 'todo-a-valider',
    label: 'À valider',
    icon: 'fas fa-check-circle',
    category: 'todo',
    group: 'a-faire',
    description: 'Nombre de demandes de carburant en attente de décision, avec un accès direct à la validation.',
    requiredPermission: Permission.RavitaillementValidate,
    defaultEnabled: true,
  },
  {
    key: 'todo-anomalies-hautes',
    label: 'Anomalies hautes en attente',
    icon: 'fas fa-exclamation-triangle',
    category: 'todo',
    group: 'a-faire',
    description: 'Demandes en attente portant une anomalie de gravité haute, non encore traitées.',
    requiredPermission: Permission.AnomaliesRead,
    defaultEnabled: true,
  },
  {
    key: 'todo-a-regulariser',
    label: 'À régulariser',
    icon: 'fas fa-unlink',
    category: 'todo',
    group: 'a-faire',
    description: 'Demandes sans véhicule ou chauffeur identifié, à relier ou à créer.',
    requiredAnyPermission: [Permission.VehiclesWrite, Permission.ChauffeursManage],
    defaultEnabled: true,
  },
  {
    key: 'todo-rejetees-mine',
    label: 'Mes demandes rejetées',
    icon: 'fas fa-undo',
    category: 'todo',
    group: 'a-faire',
    description: 'Vos demandes rejetées, à corriger et refaire.',
    requiredPermission: Permission.RavitaillementWrite,
    defaultEnabled: true,
  },
  // Off by default: "Demandes en attente" repeats the "À valider" tile (same count, same link) and
  // "Anomalies actives" is a near-duplicate of "Anomalies hautes en attente". Still available in
  // "Personnaliser" for anyone who prefers the KPI card.
  {
    key: 'kpi-pending-validations',
    label: 'Demandes en attente',
    icon: 'fas fa-check-double',
    category: 'kpi',
    group: 'indicateurs',
    description: 'Nombre de demandes de ravitaillement en attente de validation.',
    requiredPermission: Permission.RavitaillementValidate,
  },
  {
    key: 'kpi-anomalies',
    label: 'Anomalies actives',
    icon: 'fas fa-exclamation-triangle',
    category: 'kpi',
    group: 'indicateurs',
    description: 'Nombre de demandes portant au moins une anomalie non résolue (toutes gravités).',
    requiredPermission: Permission.AnomaliesRead,
  },
  {
    key: 'kpi-vehicles',
    label: 'Véhicules actifs',
    icon: 'fas fa-car',
    category: 'kpi',
    group: 'indicateurs',
    description: 'Nombre de véhicules actifs dans la flotte.',
    requiredPermission: Permission.VehiclesRead,
    defaultEnabled: true,
    demoteForSubmitters: true,
  },
  {
    key: 'kpi-monthly-spend',
    label: 'Dépenses ce mois',
    icon: 'fas fa-coins',
    category: 'kpi',
    group: 'indicateurs',
    description: 'Montant total (hors demandes rejetées) sur le mois calendaire en cours, comparé au mois précédent.',
    requiredPermission: Permission.RavitaillementRead,
    defaultEnabled: true,
    demoteForSubmitters: true,
  },
  {
    key: 'section-spend-trend',
    label: 'Tendance des dépenses',
    icon: 'fas fa-coins',
    category: 'section',
    group: 'suivi',
    description: 'Montant total (hors demandes rejetées) par mois, comparé à la même période l\'année dernière.',
    requiredPermission: Permission.RavitaillementRead,
    defaultEnabled: true,
    demoteForSubmitters: true,
  },
  {
    key: 'section-my-demandes',
    label: 'Mes demandes',
    icon: 'fas fa-user-clock',
    category: 'section',
    group: 'suivi',
    description: 'Le statut de vos dernières demandes soumises — utile si vous n\'avez pas accès à la file de validation.',
    requiredPermission: Permission.RavitaillementRead,
    defaultEnabled: true,
    demoteForValidators: true,
  },
  {
    key: 'section-pending-queue',
    label: 'À valider',
    icon: 'fas fa-check-double',
    category: 'section',
    group: 'suivi',
    description: 'Les demandes en attente de validation depuis le plus longtemps.',
    requiredPermission: Permission.RavitaillementValidate,
    defaultEnabled: true,
  },
  {
    key: 'section-anomalies-queue',
    label: 'Anomalies récentes',
    icon: 'fas fa-exclamation-triangle',
    category: 'section',
    group: 'suivi',
    description: 'Les dernières demandes ayant déclenché une anomalie.',
    requiredPermission: Permission.AnomaliesRead,
    defaultEnabled: true,
  },
  {
    key: 'section-activity-feed',
    label: 'Activité récente',
    icon: 'fas fa-history',
    category: 'section',
    group: 'suivi',
    description: 'Qui a soumis, validé ou rejeté quoi, tous modules confondus.',
    requiresFullAccess: true,
    defaultEnabled: true,
  },
  {
    key: 'kpi-orphan-files',
    label: 'Fichiers orphelins',
    icon: 'fas fa-broom',
    category: 'kpi',
    group: 'indicateurs',
    description: 'Fichiers de la bibliothèque qui ne sont plus utilisés par aucune demande — sûrs à supprimer.',
    requiredPermission: Permission.ReferenceDataManage,
    // The count comes from the file library (GET /fichiers), which needs ravitaillement:read — the tile would 403 otherwise.
    requiredAnyPermission: [Permission.RavitaillementRead],
  },
  {
    key: 'section-anomalies-by-severity',
    label: 'Répartition des anomalies par gravité',
    icon: 'fas fa-exclamation-triangle',
    category: 'section',
    group: 'suivi',
    description: 'Répartit les anomalies actives entre gravité haute et moyenne.',
    requiredPermission: Permission.AnomaliesRead,
    defaultEnabled: true,
  },
  {
    key: 'section-vehicles-by-fuel',
    label: 'Répartition Essence / Gasoil',
    icon: 'fas fa-gas-pump',
    category: 'section',
    group: 'suivi',
    description: 'Répartit le parc de véhicules actifs entre Essence et Gasoil.',
    requiresFullAccess: true,
  },
  {
    key: 'section-security-activity',
    label: 'Activité de sécurité récente',
    icon: 'fas fa-shield-alt',
    category: 'section',
    group: 'suivi',
    description: "Actions sensibles des 7 derniers jours : rôles, utilisateurs, paramètres.",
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

  /** Landing page after login (see permission.guard.ts's resolveFallbackRoute(), which this
   * preference takes priority over when set and still permitted). */
  readonly homeRoute = computed<string | null>(() => this.prefs()?.homeRoute ?? null);

  /** User-created Historique filter/sort presets (plan Vague 2, T3) — the 4 built-in views
   * (Toutes/Mes demandes/À régulariser/Anomalies du mois) are a separate, non-persisted
   * frontend constant, not part of this array. */
  readonly historiqueSavedViews = computed<HistoriqueSavedView[]>(() => this.prefs()?.historiqueSavedViews ?? []);

  /** User-created views of « Demandes de matériel » (the built-in tabs are a frontend constant). */
  readonly achatsDemandesSavedViews = computed<DemandeMaterielSavedView[]>(() => this.prefs()?.achatsDemandesSavedViews ?? []);

  /** The export models the user saved on the Export ravitaillement page. */
  readonly ravitaillementExportTemplates = computed<SavedExportTemplate[]>(() => this.prefs()?.ravitaillementExportTemplates ?? []);

  /** Vehicles list grid/table layout (audit v2, T8). */
  readonly vehiclesViewMode = computed<'grid' | 'table'>(() => this.prefs()?.vehiclesViewMode ?? 'grid');
  readonly chauffeursViewMode = computed<'grid' | 'table'>(() => this.prefs()?.chauffeursViewMode ?? 'grid');
  readonly equipesViewMode = computed<'simple' | 'tableau' | 'liste'>(() => this.prefs()?.equipesViewMode ?? 'tableau');

  /** Validation screen layout: the simple list (default), the dossier split view, the grouped table, or the analysis view. */
  readonly validationViewMode = computed<'simple' | 'dossier' | 'tableau' | 'analyse'>(() => this.prefs()?.validationViewMode ?? 'simple');

  /** Sidebar sections the user folded; an optimistic local copy is applied at once so the click feels instant. */
  private readonly collapsedOverride = signal<string[] | null>(null);
  readonly sidebarCollapsedSections = computed<string[]>(() => this.collapsedOverride() ?? this.prefs()?.sidebarCollapsedSections ?? []);
  private collapsedTimer: ReturnType<typeof setTimeout> | null = null;

  /** Folds/unfolds one sidebar section; the preference is saved after a short pause (one request for a burst of clicks). */
  toggleSidebarSection(key: string): void {
    const current = this.sidebarCollapsedSections();
    const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
    this.collapsedOverride.set(next);
    if (this.collapsedTimer) clearTimeout(this.collapsedTimer);
    this.collapsedTimer = setTimeout(() => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { sidebarCollapsedSections: next }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          this.collapsedOverride.set(null);
        },
        error: () => this.collapsedOverride.set(null),
      });
    }, 400);
  }

  /**
   * Set synchronously by updateWidgets()/resetDashboardLayout() before their PATCH is even
   * enqueued, cleared once that request's response is applied. Two "Ajouter" clicks fired
   * back-to-back both call in on the same tick — reading this first (instead of the last
   * server-confirmed `dashboardLayout`) makes effectiveWidgets() reflect the just-requested
   * state immediately, so the second call's payload is built on top of the first's, not on
   * stale pre-save data.
   */
  private readonly optimisticWidgets = signal<string[] | null>(null);

  /** Same optimistic-update role as optimisticWidgets, for the 4 section widgets' custom
   * order (drag-and-drop in the "Personnaliser" drawer) — a separate, independent axis from
   * on/off (see AuthController::updateWorkspacePreferences). `undefined` = no pending
   * override (as opposed to `null`, a deliberate "back to catalog order" reset). */
  private readonly optimisticSectionOrder = signal<string[] | null | undefined>(undefined);

  /**
   * Every updateWidgets()/updateSectionOrder()/resetDashboardLayout() PATCH is appended here
   * rather than fired directly — the optimistic signals above only fix what each request's
   * payload contains, not what order their responses land in. Two concurrent PATCHes to the
   * same endpoint can resolve out of order over the network; whichever response arrives last
   * unconditionally overwrites `currentUser`, so an in-flight-but-earlier request finishing
   * after a later one would silently revert it. Chaining through this promise makes every
   * PATCH wait for the previous one's response before firing, so responses always land in
   * request order.
   */
  private requestChain: Promise<void> = Promise.resolve();

  /** Falls back to the default widget set until the user manually customizes the widget builder at least once. */
  readonly effectiveWidgets = computed(() => {
    const optimistic = this.optimisticWidgets();
    if (optimistic) return optimistic;
    const saved = this.dashboardLayout()?.widgets;
    return saved ? this.withLegacyTodoTiles(saved) : this.defaultWidgetOrder();
  });

  /** Falls back to `null` (caller resolves that as "catalog declaration order") until the
   * user drags a section for the first time. */
  readonly effectiveSectionOrder = computed<string[] | null>(() => {
    const optimistic = this.optimisticSectionOrder();
    return optimistic !== undefined ? optimistic : this.dashboardLayout()?.sectionOrder ?? null;
  });

  /** Widgets shown on first load and after "Réinitialiser" — everything else is opt-in only via "Widgets disponibles".
   * Full-access-only widgets (e.g. "Charge par agent") are excluded entirely for other roles, not just hidden.
   *
   * "Pure submitter" profile (RavitaillementWrite held, none of Validate/AnomaliesRead/full-
   * access) skips demoteForSubmitters widgets by default — fleet-management/budget KPIs a
   * technicien-shaped account doesn't need to see unprompted (audit finding: a technicien
   * landed on "Véhicules actifs"/"Dépenses ce mois" by default instead of "Mes demandes", the
   * one widget actually relevant to their daily task). Detected purely by permission, not role
   * name, so any custom role shaped the same way gets the same tailored defaults. Still fully
   * toggleable via "Personnaliser" — this only changes the unprompted first-load set. */
  defaultWidgetOrder(): string[] {
    const isSubmitterOnly =
      this.authService.hasPermission(Permission.RavitaillementWrite) &&
      !this.authService.hasPermission(Permission.RavitaillementValidate) &&
      !this.authService.hasPermission(Permission.AnomaliesRead) &&
      !this.authService.isFullAccess;

    const isValidatorOnly =
      this.authService.hasPermission(Permission.RavitaillementValidate) &&
      !this.authService.hasPermission(Permission.RavitaillementWrite) &&
      !this.authService.isFullAccess;

    return DASHBOARD_WIDGET_CATALOG.filter(
      (w) =>
        w.defaultEnabled &&
        !(isSubmitterOnly && w.demoteForSubmitters) &&
        !(isValidatorOnly && w.demoteForValidators) &&
        this.isPermitted(w)
    ).map((w) => w.key);
  }

  /** Full-access / permission gates of one catalog entry (shared by the default set and the legacy-layout migration). */
  private isPermitted(w: DashboardWidgetMeta): boolean {
    return (
      (!w.requiresFullAccess || this.authService.isFullAccess) &&
      (!w.requiredPermission || this.authService.hasPermission(w.requiredPermission)) &&
      (!w.requiredAnyPermission?.length || this.authService.hasAnyPermission(w.requiredAnyPermission))
    );
  }

  /**
   * A layout saved before the "À faire" tiles became widgets lists no `todo-*` key, so the banner
   * would vanish for that user overnight. Such a layout gets the permitted default tiles appended
   * (it can still remove them afterwards through "Personnaliser"). Known limit: a user who
   * deliberately turns all four tiles off gets them back on the next load.
   */
  private withLegacyTodoTiles(saved: string[]): string[] {
    if (saved.some((key) => key.startsWith('todo-'))) return saved;
    const tiles = DASHBOARD_WIDGET_CATALOG.filter((w) => w.category === 'todo' && w.defaultEnabled && this.isPermitted(w)).map((w) => w.key);
    return [...tiles, ...saved];
  }

  updateWidgets(widgets: string[]): Observable<User> {
    this.optimisticWidgets.set(widgets);
    return this.enqueuePatch({ widgets });
  }

  /** Drag-to-reorder the 4 section widgets — independent of updateWidgets()'s on/off axis,
   * see AuthController::updateWorkspacePreferences's partial-update handling. */
  updateSectionOrder(sectionOrder: string[]): Observable<User> {
    this.optimisticSectionOrder.set(sectionOrder);
    return this.enqueuePatch({ sectionOrder });
  }

  /** Independent of dashboardLayout — a simple direct PATCH, no optimistic/request-chaining
   * machinery needed since this field isn't updated in rapid succession like widgets are. */
  updateHomeRoute(route: string | null): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { homeRoute: route }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  /** Appends a new saved view and persists the whole array — atomic replace, same simple
   * direct-PATCH shape as updateHomeRoute() (not edited in rapid succession like dashboard
   * widgets, so no optimistic/request-chaining machinery needed). */
  saveHistoriqueView(view: HistoriqueSavedView): Observable<User> {
    return this.patchHistoriqueSavedViews([...this.historiqueSavedViews(), view]);
  }

  saveAchatsDemandesView(view: DemandeMaterielSavedView): Observable<User> {
    return this.patchAchatsDemandesSavedViews([...this.achatsDemandesSavedViews(), view]);
  }

  deleteAchatsDemandesView(id: string): Observable<User> {
    return this.patchAchatsDemandesSavedViews(this.achatsDemandesSavedViews().filter((v) => v.id !== id));
  }

  deleteHistoriqueView(id: string): Observable<User> {
    return this.patchHistoriqueSavedViews(this.historiqueSavedViews().filter((v) => v.id !== id));
  }

  /** Same simple direct-PATCH shape as updateHomeRoute() — a scalar toggled occasionally. */
  updateVehiclesViewMode(mode: 'grid' | 'table'): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { vehiclesViewMode: mode }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  /** Same direct-PATCH shape: the layout of Administration › Équipes. */
  updateEquipesViewMode(mode: 'simple' | 'tableau' | 'liste'): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { equipesViewMode: mode }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  /** Same direct-PATCH shape as updateVehiclesViewMode() — the chauffeurs list has the same cards/table toggle. */
  updateChauffeursViewMode(mode: 'grid' | 'table'): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { chauffeursViewMode: mode }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  /** Same direct-PATCH shape as updateVehiclesViewMode(). */
  updateValidationViewMode(mode: 'simple' | 'dossier' | 'tableau' | 'analyse'): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { validationViewMode: mode }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  /** Persists the complete list of saved export models (atomic replace, like the Historique's views). */
  saveRavitaillementExportTemplates(templates: SavedExportTemplate[]): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { ravitaillementExportTemplates: templates }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  private patchAchatsDemandesSavedViews(views: DemandeMaterielSavedView[]): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { achatsDemandesSavedViews: views }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  private patchHistoriqueSavedViews(views: HistoriqueSavedView[]): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { historiqueSavedViews: views }).subscribe({
        next: (user) => {
          this.authService.setCurrentUser(user);
          subscriber.next(user);
        },
        error: (error) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
    });
  }

  resetDashboardLayout(): Observable<User> {
    this.optimisticWidgets.set(this.defaultWidgetOrder());
    this.optimisticSectionOrder.set(null);
    return this.enqueuePatch(null);
  }

  /** Queues a PATCH behind whatever's already in flight — see requestChain above. */
  private enqueuePatch(dashboardLayout: { widgets?: string[]; sectionOrder?: string[] } | null): Observable<User> {
    return new Observable<User>((subscriber) => {
      this.requestChain = this.requestChain.then(
        () =>
          new Promise<void>((resolveTurn) => {
            this.http.patch<User>(`${this.apiUrl}/user/workspace-preferences`, { dashboardLayout }).subscribe({
              next: (user) => {
                this.authService.setCurrentUser(user);
                this.optimisticWidgets.set(null);
                this.optimisticSectionOrder.set(undefined);
                subscriber.next(user);
              },
              error: (error) => {
                this.optimisticWidgets.set(null);
                this.optimisticSectionOrder.set(undefined);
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
