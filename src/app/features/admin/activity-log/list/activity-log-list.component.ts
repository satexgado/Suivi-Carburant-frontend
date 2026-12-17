import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { DatePipe } from '@angular/common';
import { Subject, debounceTime, distinctUntilChanged, forkJoin } from 'rxjs';
import { EmptyStateComponent, SparklineComponent, SparklinePoint, UserLinkComponent, UserLinkIconComponent } from '../../../../shared';
import { ActivityLogService } from '../data/activity-log.service';
import { AdminUserService } from '../../users/data/admin-user.service';
import { ActivityLog, ActivityLogFilter, ActivityLogTopActor } from '../../../../core/models/admin/activity-log.model';
import { AdminUser } from '../../../../core/models/admin/admin-user.model';
import { PaginationMeta } from '../../../../core/models/common/pagination.model';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsAvatarComponent } from '../../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsFilterPopoverComponent } from '../../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { ScrollMemoryService } from '../../../../core/services/scroll-memory.service';
import { actionLabel, actionVariant } from '../../../../core/utils/activity-log.util';

interface ActionGroup {
  group: string;
  actions: string[];
}

/** Quick-filter chips for the most frequent lookups — orthogonal to the detailed popover
 * filters below (action/actor/dates), which stay for finer combinations. */
type ChipFilter = 'all' | 'connexions' | 'suppressions' | 'settings';

interface DayGroup {
  label: string;
  logs: ActivityLog[];
}

const GROUP_LABELS: Record<string, string> = {
  auth: 'Connexion',
  users: 'Utilisateurs',
  roles: 'Rôles',
  vehicles: 'Véhicules',
  chauffeurs: 'Chauffeurs',
  fichiers: 'Fichiers',
  'demandes-carburant': 'Demandes de ravitaillement',
  'document-types': 'Types de documents',
  regions: 'Régions',
  sites: 'Sites',
  motifs: 'Motifs',
  projets: 'Projets',
  'types-vehicule': 'Types de véhicule',
  marques: 'Marques',
  modeles: 'Modèles',
  'import-export': 'Import / Export Véhicule',
  'export-ravitaillement': 'Export ravitaillement',
  reporting: 'Statistiques et Analyse',
  settings: 'Paramètres',
};

@Component({
  selector: 'app-activity-log-list',
  imports: [LoadErrorComponent, 
    DatePipe,
    EmptyStateComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsPaginationComponent,
    SparklineComponent,
    DsAvatarComponent,
    UserLinkComponent,
    UserLinkIconComponent,
    DsFilterPopoverComponent,
  ],
  templateUrl: './activity-log-list.component.html',
  styleUrl: './activity-log-list.component.scss',
})
export class ActivityLogListComponent implements OnInit, OnDestroy {
  private readonly activityLogService = inject(ActivityLogService);
  private readonly userService = inject(AdminUserService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private readonly route = inject(ActivatedRoute);
  private static readonly SCROLL_KEY = 'activity-log-list';

  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  protected readonly rows = signal<ActivityLog[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly search = signal('');
  protected readonly actorFilter = signal('');
  protected readonly actionFilter = signal('');
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly actors = signal<AdminUser[]>([]);
  protected readonly actionGroups = signal<ActionGroup[]>([]);
  protected readonly sparklinePoints = signal<SparklinePoint[]>([]);
  protected readonly topActor = signal<ActivityLogTopActor | null>(null);
  protected readonly chipFilter = signal<ChipFilter>('all');

  // Progressive disclosure: these 4 filters used to sit permanently inline in the
  // toolbar — tucked behind ds-filter-popover, same as every other filtered list screen.
  protected readonly activeFilterCount = computed(
    () => (this.actorFilter() ? 1 : 0) + (this.actionFilter() ? 1 : 0) + (this.dateFrom() ? 1 : 0) + (this.dateTo() ? 1 : 0)
  );

  /** Derived purely from the sparkline points already on screen — no extra network call. */
  protected readonly peakDay = computed(() => {
    const points = this.sparklinePoints();
    if (points.length === 0) return null;
    return points.reduce((max, point) => (point.count > max.count ? point : max), points[0]);
  });

  protected readonly weekTotal = computed(() => {
    const points = this.sparklinePoints();
    return points.slice(-7).reduce((sum, point) => sum + point.count, 0);
  });

  /** DatePipe's 'EEEE' format falls back to en-US (no locale registered) — format manually to stay in French.
   * Appends a local midnight time so the YYYY-MM-DD string isn't parsed as UTC (which can shift the weekday). */
  protected peakDayLabel(dateKey: string): string {
    return new Date(`${dateKey}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long' });
  }

  /** Fixed-length placeholder array for skeleton rows while loading(). */
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i);

  /** Match component to data shape: this is timestamped/event data, better read as a
   * chronological timeline (grouped by day) than as flat table rows — reuses the same
   * .history-list/.history-item primitive already used for a dossier's own event history. */
  protected readonly groupedRows = computed<DayGroup[]>(() => {
    const groups = new Map<string, ActivityLog[]>();
    for (const log of this.rows()) {
      const key = new Date(log.createdAt).toDateString();
      groups.set(key, [...(groups.get(key) ?? []), log]);
    }
    return Array.from(groups.entries()).map(([key, logs]) => ({ label: this.dayLabel(key), logs }));
  });

  private filter: ActivityLogFilter = { page: 1, per_page: 15 };

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  ngOnInit(): void {
    // Deep-link from Paramètres' "Historique des réglages" (plan Lot 5 §4) — pre-selects
    // the "Paramètres" chip instead of landing on the unfiltered log.
    if (this.route.snapshot.queryParamMap.get('group') === 'settings') {
      this.chipFilter.set('settings');
      this.filter = { ...this.filter, group: 'settings' };
    }
    // Deep-link from a vehicle / chauffeur detail page ("Historique des modifications"): that record's log only.
    const subjectType = this.route.snapshot.queryParamMap.get('subject_type');
    const subjectId = Number(this.route.snapshot.queryParamMap.get('subject_id'));
    if ((subjectType === 'Vehicle' || subjectType === 'Chauffeur') && subjectId > 0) {
      this.subjectLabel.set(`${subjectType === 'Vehicle' ? 'Véhicule' : 'Chauffeur'} n° ${subjectId}`);
      this.filter = { ...this.filter, subject_type: subjectType, subject_id: subjectId };
    }

    this.loading.set(true);
    this.loadFailed.set(false);
    forkJoin({
      logs: this.activityLogService.list(this.filter),
      actors: this.userService.list({ per_page: 100 }),
      actions: this.activityLogService.listActions(),
    }).subscribe({
      next: ({ logs, actors, actions }) => {
        this.rows.set(logs.data);
        this.meta.set(logs.meta);
        this.actors.set(actors.data);
        this.actionGroups.set(this.groupActions(actions.data));
        this.loading.set(false);
        const savedScrollTop = this.scrollMemory.restore(ActivityLogListComponent.SCROLL_KEY);
        if (savedScrollTop !== null) {
          setTimeout(() => window.scrollTo({ top: savedScrollTop }));
        }
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
    this.loadSparkline();
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(ActivityLogListComponent.SCROLL_KEY, window.scrollY);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  protected onActorFilterChange(value: string): void {
    this.actorFilter.set(value);
    this.filter = { ...this.filter, actor_id: value ? Number(value) : undefined, page: 1 };
    this.load();
  }

  protected onActionFilterChange(value: string): void {
    this.actionFilter.set(value);
    this.filter = { ...this.filter, action: value || undefined, page: 1 };
    this.load();
  }

  /** Quick-filter chips — combined in AND with the popover filters and search above. */
  protected onChipFilterChange(chip: ChipFilter): void {
    this.chipFilter.set(chip);
    const group = chip === 'connexions' ? 'auth' : chip === 'settings' ? 'settings' : undefined;
    const verb = chip === 'suppressions' ? 'deleted' : undefined;
    this.filter = { ...this.filter, group, verb, page: 1 };
    this.load();
  }

  protected onDateFromChange(value: string): void {
    this.dateFrom.set(value);
    this.filter = { ...this.filter, date_from: value || undefined, page: 1 };
    this.load();
  }

  protected onDateToChange(value: string): void {
    this.dateTo.set(value);
    this.filter = { ...this.filter, date_to: value || undefined, page: 1 };
    this.load();
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  /** « Véhicule n° 12 ✕ » — shown while the log is narrowed to one record by a deep link. */
  protected readonly subjectLabel = signal<string | null>(null);

  protected clearSubject(): void {
    this.subjectLabel.set(null);
    this.filter = { ...this.filter, subject_type: undefined, subject_id: undefined, page: 1 };
    this.load();
  }

  protected resetFilters(): void {
    this.subjectLabel.set(null);
    this.search.set('');
    this.actorFilter.set('');
    this.actionFilter.set('');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.chipFilter.set('all');
    this.filter = { page: 1, per_page: 15 };
    this.load();
  }

  /** Clicking a name/avatar in a row reuses the existing actor filter — same state the popover select reflects. */
  protected onActorNameClick(log: ActivityLog): void {
    if (log.actorId === null) return;
    this.onActorFilterChange(String(log.actorId));
  }

  private dayLabel(dateKey: string): string {
    const date = new Date(dateKey);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) {
      return "Aujourd'hui";
    }
    if (date.toDateString() === yesterday.toDateString()) {
      return 'Hier';
    }
    return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  private groupActions(actions: string[]): ActionGroup[] {
    const byGroup = new Map<string, string[]>();
    for (const action of actions) {
      const prefix = action.split(':')[0];
      byGroup.set(prefix, [...(byGroup.get(prefix) ?? []), action]);
    }
    return Array.from(byGroup.entries()).map(([prefix, groupActions]) => ({
      group: GROUP_LABELS[prefix] ?? prefix,
      actions: groupActions,
    }));
  }

  protected load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.activityLogService.list(this.filter).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
    this.loadSparkline();
  }

  /** Reflects the same actor/action/group/verb/search/date filters as the list below it. */
  private loadSparkline(): void {
    const { action, group, verb, actor_id, date_from, date_to, search } = this.filter;
    this.activityLogService.dailyCounts({ action, group, verb, actor_id, date_from, date_to, search }).subscribe({
      next: ({ points, topActor }) => {
        this.sparklinePoints.set(points);
        this.topActor.set(topActor);
      },
      error: () => {
        this.sparklinePoints.set([]);
        this.topActor.set(null);
      },
    });
  }
}
