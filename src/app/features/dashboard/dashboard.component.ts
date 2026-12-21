import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { AuthService } from '../../core/services/auth.service';
import { resolvePeriod } from '../../core/utils/period.util';
import { typeCarburantLabel } from '../../core/models/vehicle/vehicle.model';
import { RavitaillementBadgeService } from '../../core/services/ravitaillement-badge.service';
import {
  DASHBOARD_WIDGET_CATALOG,
  DASHBOARD_WIDGET_GROUP_LABELS,
  DashboardWidgetMeta,
  WorkspaceProfileService,
} from '../../core/services/workspace-profile.service';
import { NotificationService } from '../../core/services/notification.service';
import { StatisticsService } from '../reporting/data/statistics.service';
import { SavedReportsService } from '../reporting/data/saved-reports.service';
import { DemandeCarburantService } from '../ravitaillement/data/demande-carburant.service';
import { AnomalieService } from '../ravitaillement/data/anomalie.service';
import { ActivityLogService } from '../admin/activity-log/data/activity-log.service';
import { FichierService } from '../fichiers/data/fichier.service';
import { DemandeCarburant, StatutDemande } from '../../core/models/ravitaillement/demande-carburant.model';
import { ActivityLog } from '../../core/models/admin/activity-log.model';
import { Permission } from '../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../design-system/ui/ds-badge/ds-badge.component';
import { EmptyStateComponent, PreviewDrawerComponent, FcfaPipe } from '../../shared';
import { DashboardReportWidgetComponent } from './dashboard-report-widget.component';
import { actionLabel, actionVariant } from '../../core/utils/activity-log.util';
import { ConfirmDialogService } from '../../shared/ui/confirm-dialog/confirm-dialog.service';
import { EntityPreviewService } from '../../core/services/entity-preview.service';

interface KpiWidgetView {
  meta: DashboardWidgetMeta;
  value: number;
  link: string;
  queryParams: Record<string, string>;
}

/** Audit v2, B1 — the dashboard's "À faire" banner: one tile per actionable queue relevant
 * to the current user's permissions, each with a direct action rather than just a count. */
interface TodoTile {
  key: string;
  icon: string;
  label: string;
  /** null = count not known (still loading or the request failed) — rendered "—", never a false 0. */
  value: number | null;
  subtext: string;
  link: string;
  queryParams?: Record<string, string>;
}

/** [routerLink] does not parse an embedded `?query` in a plain string — it percent-encodes
 * the whole thing as one path segment (confirmed live: the "à régulariser" href came out
 * as "/historique%3Fnon_lie%3D1"). Path and query params are kept separate here and bound to
 * [routerLink]/[queryParams] independently instead. */
const KPI_LINKS: Record<string, { path: string; queryParams?: Record<string, string> }> = {
  'kpi-pending-validations': { path: '/validation' },
  'kpi-anomalies': { path: '/anomalies' },
  'kpi-vehicles': { path: '/vehicles' },
  'kpi-monthly-spend': { path: '/statistiques' },
  'kpi-orphan-files': { path: '/fichiers', queryParams: { orphelins: '1' } },
};

/** Destination and one-line hint of each "À faire" tile (the widgets themselves live in DASHBOARD_WIDGET_CATALOG). */
const TODO_TILE_TARGETS: Record<string, { path: string; subtext: string; queryParams?: Record<string, string> }> = {
  'todo-a-valider': { path: '/validation', subtext: 'Demandes de carburant en attente de décision.' },
  'todo-anomalies-hautes': { path: '/anomalies', subtext: 'Gravité haute, non encore traitées.' },
  'todo-a-regulariser': { path: '/historique/a-regulariser', subtext: 'Demandes sans véhicule ou chauffeur lié.' },
  'todo-rejetees-mine': { path: '/historique', subtext: 'À corriger et refaire.', queryParams: { rejetees_mine: '1' } },
};

/**
 * Optional landing screen (plan §Lot 3/B3, redesigned on user-supplied mockup) — does not
 * replace /saisie's default redirect, reachable only via the nav. 4 KPI tiles + 4 fixed-shape
 * sections (spend trend, validation queue, anomaly queue, activity feed), all individually
 * toggleable via "Personnaliser"/"Réinitialiser" (DASHBOARD_WIDGET_CATALOG), plus any
 * `report:{id}` widgets pinned from Statistiques et Analyse.
 */
@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    RouterLink,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    DsCardComponent,
    DsBadgeComponent,
    PreviewDrawerComponent,
    EmptyStateComponent,
    DashboardReportWidgetComponent,
    FcfaPipe,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  protected readonly authService = inject(AuthService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly badges = inject(RavitaillementBadgeService);
  protected readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly statisticsService = inject(StatisticsService);
  private readonly savedReportsService = inject(SavedReportsService);
  private readonly demandeCarburantService = inject(DemandeCarburantService);
  private readonly anomalieService = inject(AnomalieService);
  private readonly activityLogService = inject(ActivityLogService);
  private readonly fichierService = inject(FichierService);

  protected readonly Permission = Permission;
  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  protected readonly pickerOpen = signal(false);

  protected readonly todayLabel = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  protected readonly monthlySpend = signal<number | null>(null);
  protected readonly monthlySpendDeltaPercent = signal<number | null>(null);
  protected readonly spendTrendReportId = signal<number | null>(null);
  protected readonly myDemandes = signal<DemandeCarburant[]>([]);
  protected readonly pendingPreview = signal<DemandeCarburant[]>([]);
  protected readonly anomaliesPreview = signal<DemandeCarburant[]>([]);
  protected readonly recentActivity = signal<ActivityLog[]>([]);
  /** Distinguishes a genuine fetch failure from a legitimately empty section — each of the
   * 4 preview lists above previously rendered identically ("Aucune X") whether the request
   * failed or truly returned nothing (audit finding). */
  protected readonly myDemandesError = signal(false);
  protected readonly pendingPreviewError = signal(false);
  protected readonly anomaliesPreviewError = signal(false);
  protected readonly recentActivityError = signal(false);

  protected readonly orphanFilesCount = signal<number | null>(null);
  protected readonly rejectedMineCount = signal<number | null>(null);
  protected readonly anomaliesHautesEnAttenteCount = signal<number | null>(null);
  // The shell already fetched /anomalies/counts: the severity widget reads the same response from the badge service.
  protected readonly anomaliesBySeverite = this.badges.anomalyBySeverite;
  protected readonly anomaliesBySeveriteError = this.badges.anomalyCountsError;
  protected readonly vehiclesByFuel = signal<{ label: string; value: number }[] | null>(null);
  protected readonly vehiclesByFuelError = signal(false);
  protected readonly securityActivity = signal<ActivityLog[]>([]);
  protected readonly securityActivityError = signal(false);

  protected readonly anomaliesBySeveriteTotal = computed(() => {
    const counts = this.anomaliesBySeverite();
    return counts ? counts.haute + counts.moyenne : 0;
  });
  protected readonly vehiclesByFuelTotal = computed(() => (this.vehiclesByFuel() ?? []).reduce((sum, p) => sum + p.value, 0));

  protected readonly groupLabels = DASHBOARD_WIDGET_GROUP_LABELS;

  protected readonly enabledKeys = computed(() => new Set(this.workspaceProfile.effectiveWidgets()));

  protected readonly kpiWidgets = computed<KpiWidgetView[]>(() => {
    const enabled = this.enabledKeys();
    return this.availableCatalog()
      .filter((w) => w.category === 'kpi' && enabled.has(w.key))
      .map((meta) => {
        const target = KPI_LINKS[meta.key] ?? { path: '/' };
        return { meta, value: this.kpiValue(meta.key), link: target.path, queryParams: target.queryParams ?? {} };
      });
  });

  /** Every section widget the user can see (permission-gated via availableCatalog()),
   * including currently-disabled ones — grayed/dashed but never dropped from the list, so
   * re-enabling one doesn't require guessing where it was. Reordered per
   * WorkspaceProfileService.effectiveSectionOrder() (drag-and-drop in "Personnaliser"),
   * falling back to catalog declaration order until the user customizes it; any widget not
   * yet present in a stored order (e.g. added to the catalog after the user last
   * reordered) is appended, never silently dropped. Drives BOTH the picker drawer's
   * draggable list and, filtered to enabled, the dashboard's own section order below. */
  protected readonly orderedSectionCatalog = computed<DashboardWidgetMeta[]>(() => {
    const sections = this.availableCatalog().filter((w) => w.category === 'section');
    const order = this.workspaceProfile.effectiveSectionOrder();
    if (!order) {
      return sections;
    }
    const byKey = new Map(sections.map((w) => [w.key, w]));
    const ordered = order.map((key) => byKey.get(key)).filter((w): w is DashboardWidgetMeta => !!w);
    const seen = new Set(ordered.map((w) => w.key));
    return [...ordered, ...sections.filter((w) => !seen.has(w.key))];
  });

  /** The subset of orderedSectionCatalog() actually shown on the dashboard — same order, enabled only. */
  protected readonly enabledSections = computed<DashboardWidgetMeta[]>(() => {
    const enabled = this.enabledKeys();
    return this.orderedSectionCatalog().filter((w) => enabled.has(w.key));
  });

  protected readonly reportWidgetIds = computed<number[]>(() =>
    this.workspaceProfile
      .effectiveWidgets()
      .map((key) => key.match(/^report:(\d+)$/)?.[1])
      .filter((id): id is string => !!id)
      .map(Number)
  );

  protected readonly isEmpty = computed(
    () =>
      this.todoTiles().length === 0 &&
      this.kpiWidgets().length === 0 &&
      this.enabledSections().length === 0 &&
      this.reportWidgetIds().length === 0
  );

  /** The "À faire" tiles as listed in the "Personnaliser" drawer (first group). */
  protected readonly pickerTodoWidgets = computed<DashboardWidgetMeta[]>(() =>
    this.availableCatalog().filter((w) => w.category === 'todo')
  );

  /** KPI tiles aren't draggable (see plan — the mockup only shows the 4 section widgets in
   * the reorderable list), just filtered by permission for the "Personnaliser" drawer's
   * first group, same as before this redesign. */
  protected readonly pickerKpiWidgets = computed<DashboardWidgetMeta[]>(() =>
    this.availableCatalog().filter((w) => w.category === 'kpi')
  );

  /** Not memoized on hasPermission() for the same reason as availableCatalog() above —
   * re-evaluated on every access, cheap since it only reads already-loaded signals. */
  protected readonly todoTiles = computed<TodoTile[]>(() => {
    const enabled = this.enabledKeys();
    return this.availableCatalog()
      .filter((w) => w.category === 'todo' && enabled.has(w.key))
      .map((meta) => {
        const target = TODO_TILE_TARGETS[meta.key];
        return {
          key: meta.key,
          icon: meta.icon,
          label: meta.label,
          value: this.todoValue(meta.key),
          subtext: target.subtext,
          link: target.path,
          queryParams: target.queryParams,
        };
      });
  });

  /** DC-34: tiles with something to do keep the full card; a tile at zero shrinks to a quiet line below (null = not loaded yet: stays a card). */
  protected readonly todoActive = computed(() => this.todoTiles().filter((t) => t.value !== 0));
  protected readonly todoQuiet = computed(() => this.todoTiles().filter((t) => t.value === 0));

  /** Count behind one "À faire" tile — null until loaded or when the request failed (shown "—"). */
  private todoValue(key: string): number | null {
    switch (key) {
      case 'todo-a-valider':
        return this.badges.pendingCount();
      case 'todo-anomalies-hautes':
        return this.anomaliesHautesEnAttenteCount();
      case 'todo-a-regulariser':
        return this.badges.unlinkedCount();
      case 'todo-rejetees-mine':
        return this.rejectedMineCount();
      default:
        return null;
    }
  }

  ngOnInit(): void {
    // Gated individually rather than badges.refreshAll() — refreshPending()/refreshAnomalies()
    // hit endpoints requiring RavitaillementValidate/AnomaliesRead, which a technicien-shaped
    // account doesn't hold; calling them unconditionally 403s and the global error interceptor
    // surfaces each as an "Accès interdit" toast (2 of them, confirmed live). Same permission
    // as the corresponding KPI/section's own requiredPermission, so the refresh only ever fires
    // when that data could actually be shown.
    // Same permission as the "kpi-vehicles" widget (GET /vehicles needs vehicles:read) — an
    // unconditional call 403'd for every account without it (audit B-03).
    if (this.authService.hasPermission(Permission.VehiclesRead)) {
      this.badges.refreshVehiclesActive();
    }

    if (this.authService.hasPermission(Permission.RavitaillementRead)) {
      this.loadMonthlySpend();
      this.loadSpendTrendReportId();
      this.loadMyDemandes();
    }
    if (this.authService.hasPermission(Permission.RavitaillementValidate)) {
      // The shell asked for these counts a moment ago: reuse them instead of asking again.
      this.badges.refreshPending(5000);
      this.loadPendingPreview();
    }
    // Backs the "À régulariser" tile (VehiclesWrite/ChauffeursManage). The backend list() accepts
    // that pair for this non_lie-only query (see DemandeCarburantController::index()), so no
    // Read/Validate check is needed to avoid a 403 toast.
    if (this.authService.hasPermission(Permission.VehiclesWrite) || this.authService.hasPermission(Permission.ChauffeursManage)) {
      this.loadUnlinkedDemandesCount();
    }
    if (this.authService.hasPermission(Permission.AnomaliesRead)) {
      this.badges.refreshAnomalies(5000);
      this.loadAnomaliesPreview();
      this.loadAnomaliesHautesEnAttente();
    }
    // list() requires RavitaillementRead/Validate for this (non non_lie) query, a permission
    // distinct from RavitaillementWrite.
    if (
      this.authService.hasPermission(Permission.RavitaillementWrite) &&
      (this.authService.hasPermission(Permission.RavitaillementRead) || this.authService.hasPermission(Permission.RavitaillementValidate))
    ) {
      this.loadRejectedMine();
    }
    // The file library (GET /fichiers) needs ravitaillement:read on top of the tile's own permission.
    if (this.authService.hasPermission(Permission.ReferenceDataManage) && this.authService.hasPermission(Permission.RavitaillementRead)) {
      this.loadOrphanFilesCount();
    }
    if (this.authService.isFullAccess) {
      this.loadRecentActivity();
      this.loadVehiclesByFuel();
      this.loadSecurityActivity();
    }
  }

  /** Not memoized on purpose — hasPermission()/isFullAccess read a plain BehaviorSubject
   * (see AuthService), not a signal, so wrapping this in computed() would never invalidate
   * if permissions changed mid-session. Re-evaluated fresh on every call instead, same as
   * WorkspaceProfileService.defaultWidgetOrder(). */
  protected availableCatalog(): DashboardWidgetMeta[] {
    return DASHBOARD_WIDGET_CATALOG.filter(
      (w) =>
        (!w.requiresFullAccess || this.authService.isFullAccess) &&
        (!w.requiredPermission || this.authService.hasPermission(w.requiredPermission)) &&
        (!w.requiredAnyPermission?.length || this.authService.hasAnyPermission(w.requiredAnyPermission))
    );
  }

  protected isWidgetEnabled(key: string): boolean {
    return this.enabledKeys().has(key);
  }

  protected toggleWidget(key: string, checked: boolean): void {
    const current = this.workspaceProfile.effectiveWidgets();
    const widgets = checked ? [...current, key] : current.filter((k) => k !== key);
    this.workspaceProfile.updateWidgets(widgets).subscribe({
      error: () => this.notifications.error('Impossible de mettre à jour le tableau de bord.'),
    });
  }

  protected onSectionDrop(event: CdkDragDrop<DashboardWidgetMeta[]>): void {
    const reordered = [...this.orderedSectionCatalog()];
    moveItemInArray(reordered, event.previousIndex, event.currentIndex);
    this.workspaceProfile.updateSectionOrder(reordered.map((w) => w.key)).subscribe({
      error: () => this.notifications.error('Impossible de réordonner les sections.'),
    });
  }

  protected onUnpinReport(id: number): void {
    const key = `report:${id}`;
    const current = this.workspaceProfile.effectiveWidgets();
    this.workspaceProfile.updateWidgets(current.filter((k) => k !== key)).subscribe({
      error: () => this.notifications.error('Impossible de mettre à jour le tableau de bord.'),
    });
  }

  protected resetLayout(): void {
    this.confirmDialog
      .confirm({
        title: 'Réinitialiser le tableau de bord',
        message: 'Les indicateurs activés/désactivés et l\'ordre des sections personnalisé seront perdus. Continuer ?',
        confirmLabel: 'Réinitialiser',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.workspaceProfile.resetDashboardLayout().subscribe({
          error: () => this.notifications.error('Impossible de réinitialiser le tableau de bord.'),
        });
      });
  }

  protected statutVariant(statut: StatutDemande): DsBadgeVariant {
    switch (statut) {
      case StatutDemande.Valide:
        return 'success';
      case StatutDemande.Rejete:
        return 'danger';
      default:
        return 'neutral';
    }
  }

  protected statutLabel(statut: StatutDemande): string {
    switch (statut) {
      case StatutDemande.Valide:
        return 'Validée';
      case StatutDemande.Rejete:
        return 'Rejetée';
      default:
        return 'En attente';
    }
  }

  private kpiValue(key: string): number {
    switch (key) {
      case 'kpi-pending-validations':
        return this.badges.pendingCount();
      case 'kpi-anomalies':
        return this.badges.anomalyCount();
      case 'kpi-vehicles':
        return this.badges.vehiclesActiveCount();
      case 'kpi-monthly-spend':
        return this.monthlySpend() ?? 0;
      case 'kpi-orphan-files':
        return this.orphanFilesCount() ?? 0;
      default:
        return 0;
    }
  }

  /** Sums 2 datasets in one /reporting/analyze call (current month + previous month, with
   * january→december/year-1 rollover) rather than 2 requests — see plan's note on
   * StatisticsQueryService::run() preserving dataset order (Collection::map doesn't reorder). */
  private loadMonthlySpend(): void {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const prev = resolvePeriod({ key: 'month' }, now);

    this.statisticsService
      .analyze({
        metric: 'demandes_montant_total',
        dimension: 'statut',
        datasets: [
          {
            libelle: 'Mois courant',
            couleur: '#16A34A',
            chartType: 'bar',
            filters: [
              { type: 'annee', value: [String(year)] },
              { type: 'mois', value: [String(month)] },
            ],
            sort: null,
            limit: null,
          },
          {
            libelle: 'Mois précédent',
            couleur: '#94A3B8',
            chartType: 'bar',
            // The same number of days as elapsed this month (what Finances compares with): a whole previous
            // month against a month half over would show « −36 % » where Finances shows something else.
            filters: [{ type: 'periode', value: [prev.prevFrom as string, prev.prevTo as string] }],
            sort: null,
            limit: null,
          },
        ],
      }, { silent: true })
      .subscribe({
        next: (series) => {
          const sum = (points?: { value: number }[]) => (points ?? []).reduce((total, p) => total + p.value, 0);
          const current = sum(series[0]?.points);
          const previous = sum(series[1]?.points);
          this.monthlySpend.set(current);
          this.monthlySpendDeltaPercent.set(previous > 0 ? Math.round(((current - previous) / previous) * 100) : null);
        },
        error: () => {},
      });
  }

  /** "Demandes à régulariser" KPI — count-only, reuses list()'s pagination meta rather than a dedicated endpoint. */
  private loadUnlinkedDemandesCount(): void {
    // Same count as the sidebar's « À régulariser » badge (asked by the shell a moment ago).
    this.badges.refreshUnlinked(5000);
  }

  /** "Fichiers orphelins" KPI — same count-only pattern as above. */
  private loadOrphanFilesCount(): void {
    this.fichierService.list({ orphelins: true, per_page: 1 }).subscribe({
      next: (response) => this.orphanFilesCount.set(response.meta.total),
      error: () => {},
    });
  }

  /** "Anomalies hautes en attente" B1 tile — reuses the statut/severite filters added to
   * AnomaliesController::index() for T5 (Étape 6). */
  private loadAnomaliesHautesEnAttente(): void {
    this.anomalieService.index({ statut: 'en_attente', severite: 'haute', per_page: 1 }).subscribe({
      next: (response) => this.anomaliesHautesEnAttenteCount.set(response.meta.total),
      error: () => {},
    });
  }

  /** "Mes demandes rejetées à reprendre" B1 tile — count-only, same pattern as loadUnlinkedDemandesCount(). */
  private loadRejectedMine(): void {
    const currentUserId = this.authService.currentUser?.id;
    if (!currentUserId) {
      return;
    }
    this.demandeCarburantService.list({ created_by: currentUserId, statut: StatutDemande.Rejete, per_page: 1 }).subscribe({
      next: (response) => this.rejectedMineCount.set(response.meta.total),
      error: () => {},
    });
  }

  protected loadMyDemandes(): void {
    const currentUserId = this.authService.currentUser?.id;
    if (!currentUserId) {
      return;
    }
    this.myDemandesError.set(false);
    this.demandeCarburantService.list({ created_by: currentUserId, per_page: 5 }).subscribe({
      next: (response) => this.myDemandes.set(response.data),
      error: () => this.myDemandesError.set(true),
    });
  }

  protected loadPendingPreview(): void {
    this.pendingPreviewError.set(false);
    this.demandeCarburantService.pendingList({ per_page: 5 }).subscribe({
      next: (response) => this.pendingPreview.set(response.data),
      error: () => this.pendingPreviewError.set(true),
    });
  }

  protected loadAnomaliesPreview(): void {
    this.anomaliesPreviewError.set(false);
    this.anomalieService.index({ per_page: 5 }).subscribe({
      next: (response) => this.anomaliesPreview.set(response.data),
      error: () => this.anomaliesPreviewError.set(true),
    });
  }

  protected loadRecentActivity(): void {
    this.recentActivityError.set(false);
    this.activityLogService.list({ per_page: 5 }).subscribe({
      next: (response) => this.recentActivity.set(response.data),
      error: () => this.recentActivityError.set(true),
    });
  }

  /** « Réessayer » of the severity widget: the badge service owns the request. */
  protected loadAnomaliesBySeverite(): void {
    this.badges.refreshAnomalies();
  }

  /** Reuses the existing `vehicles_count` metric × `type_carburant` dimension (already
   * supported server-side — see MetricCatalog.php/DimensionCatalog.php — just never
   * surfaced anywhere on the frontend before this widget). */
  protected loadVehiclesByFuel(): void {
    this.vehiclesByFuelError.set(false);
    this.statisticsService
      .analyze(
        {
          metric: 'vehicles_count',
          dimension: 'type_carburant',
          datasets: [{ libelle: 'Véhicules', couleur: '#16A34A', chartType: 'bar', filters: [], sort: null, limit: null }],
        },
        { silent: true }
      )
      .subscribe({
        next: (series) =>
          this.vehiclesByFuel.set(
            (series[0]?.points ?? []).map((p) => ({ label: typeCarburantLabel(p.label), value: p.value }))
          ),
        error: () => this.vehiclesByFuelError.set(true),
      });
  }

  /** Last 7 days of roles/users/settings actions — see ActivityLogController's `groups` filter. */
  protected loadSecurityActivity(): void {
    this.securityActivityError.set(false);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    this.activityLogService
      .list({ groups: 'roles,users,settings', date_from: sevenDaysAgo.toISOString().slice(0, 10), per_page: 5 })
      .subscribe({
        next: (response) => this.securityActivity.set(response.data),
        error: () => this.securityActivityError.set(true),
      });
  }

  private loadSpendTrendReportId(): void {
    this.savedReportsService.listDefault().subscribe({
      next: (reports) => {
        const match = reports.find((r) => r.metric === 'demandes_montant_total' && r.dimension === 'mois');
        this.spendTrendReportId.set(match?.id ?? null);
      },
      error: () => {},
    });
  }
}
