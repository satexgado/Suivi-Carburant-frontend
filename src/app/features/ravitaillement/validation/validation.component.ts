import { NgTemplateOutlet } from '@angular/common';
import { Observable, forkJoin } from 'rxjs';
import { Component, HostListener, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeNavState } from '../../../core/models/ravitaillement/demande-nav-state.model';
import {
  BatchValidateResult,
  DemandeCarburant,
  RejectDemandePayload,
  StatutDemande,
  ValidateDemandePayload,
} from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { FichierService } from '../../fichiers/data/fichier.service';
import { EmptyStateComponent } from '../../../shared';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { ImageLightboxComponent } from '../../../shared/ui/image-lightbox/image-lightbox.component';
import { RejectDemandeModalComponent } from '../../../shared/ui/reject-demande-modal/reject-demande-modal.component';
import { ValidateDemandeModalComponent } from '../../../shared/ui/validate-demande-modal/validate-demande-modal.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { ValidationQueueItemComponent } from './validation-queue-item/validation-queue-item.component';
import { ValidationFolderComponent } from './validation-folder/validation-folder.component';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { SiteService } from '../../admin/reference-data/data/site.service';
import { ValidationViewMode, ValidationViewSwitchComponent } from './views/validation-view-switch/validation-view-switch.component';
import { ValidationTableViewComponent } from './views/validation-table-view/validation-table-view.component';
import { ValidationAnalysisViewComponent } from './views/validation-analysis-view/validation-analysis-view.component';
import { ValidationSimpleViewComponent } from './views/validation-simple-view/validation-simple-view.component';
import { orderByGravity } from './views/validation-order.util';

interface ValidationListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
}

interface FolderDocs {
  demandeId: number;
  photoCompteurUrl: string | null;
  photoFactureUrl: string | null;
  dynamicUrls: Map<number, string>;
}

const OFFLINE_CACHE_KEY = 'validation-list';

type QueueSort = 'date_asc' | 'date_desc' | 'montant_desc';

/** Sort menu option → params of GET /demandes-carburant/pending. */
const QUEUE_SORT_PARAMS: Record<QueueSort, { sort: 'date' | 'montant'; direction: 'asc' | 'desc' }> = {
  date_asc: { sort: 'date', direction: 'asc' },
  date_desc: { sort: 'date', direction: 'desc' },
  montant_desc: { sort: 'montant', direction: 'desc' },
};

@Component({
  selector: 'app-validation',
  imports: [PluralPipe,
    NgTemplateOutlet,
    EmptyStateComponent,
    DsPaginationComponent,
    DsBadgeComponent,
    ImageLightboxComponent,
    RejectDemandeModalComponent,
    ValidateDemandeModalComponent,
    ValidationQueueItemComponent,
    ValidationFolderComponent,
    ValidationViewSwitchComponent,
    ValidationTableViewComponent,
    ValidationAnalysisViewComponent,
    ValidationSimpleViewComponent,
  ],
  templateUrl: './validation.component.html',
  styleUrl: './validation.component.scss',
})
export class ValidationComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly fichierService = inject(FichierService);
  private readonly undoToast = inject(UndoToastService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly siteService = inject(SiteService);

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  /** What the server returned for the loaded page(s). `rows` is this minus the demandes decided but still inside their « Annuler » window. */
  private readonly allRows = signal<DemandeCarburant[]>([]);
  /** Demandes decided on this screen whose real request is still held behind the undo toast — hidden from every view meanwhile. */
  private readonly pendingDecisionIds = signal<ReadonlySet<number>>(new Set());
  protected readonly rows = computed(() => {
    const pending = this.pendingDecisionIds();
    return pending.size === 0 ? this.allRows() : this.allRows().filter((r) => !pending.has(r.id));
  });
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly processingId = signal<number | null>(null);
  protected readonly loadError = signal(false);
  /** Timestamp of the last approve/reject — see decisionCooldown(). */
  private lastDecisionAt = 0;
  private pendingFocusId: number | null = null;

  // F6 — fixed-length placeholder arrays for the shape-matched skeleton, same pattern as historique.component.ts's skeletonRows.
  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);
  protected readonly skeletonFigures = Array.from({ length: 4 }, (_, i) => i);
  protected readonly skeletonPhotos = Array.from({ length: 2 }, (_, i) => i);

  // ---- Split view selection (V1) ----
  protected readonly selectedId = signal<number | null>(null);
  protected readonly selectedRow = computed(() => this.rows().find((r) => r.id === this.selectedId()) ?? null);

  protected readonly photoCompteurUrl = signal<string | null>(null);
  protected readonly photoFactureUrl = signal<string | null>(null);
  protected readonly photoCompteurLoading = signal(false);
  protected readonly photoFactureLoading = signal(false);
  protected readonly dynamicDocumentUrls = signal<Map<number, string>>(new Map());
  private activeObjectUrls: string[] = [];

  // V6 — previousKm/consumptionContext/plafondMontant only ever come back on the show()
  // response, never on the pending-list rows themselves, so the comparison line in the
  // folder needs its own fetch on selection. Reset to null immediately on every selection
  // change so the previous row's numbers never flash under a different demande's dossier
  // while this loads.
  protected readonly selectedDemandeDetail = signal<DemandeCarburant | null>(null);

  /** Decisions taken during this visit (validated, rejected, batch) — the « traitées » half of the header's progress. */
  protected readonly decidedCount = signal(0);

  /** Router state of « Ouvrir la fiche complète »: the queue's sort/filter, replayed by the detail page for its « N sur M » walk. */
  protected readonly fullState = computed<DemandeNavState>(() => {
    const query: Record<string, string | number> = {};
    if (this.viewMode() === 'dossier') {
      const filter = this.queueFilter();
      const { sort, direction } = QUEUE_SORT_PARAMS[this.sortBy()];
      query['sort'] = sort;
      query['direction'] = direction;
      if (filter === 'sans_anomalie') query['anomalie'] = 'sans';
      if (filter === 'avec_anomalie') query['anomalie'] = 'avec';
    } else {
      // Tableau / Analyse list the whole queue by gravity (and the search / site filters of the table).
      query['sort'] = 'gravite';
      if (this.search()) query['search'] = this.search();
      if (this.siteId() !== null) query['site_id'] = this.siteId()!;
    }
    return { from: 'validation', label: 'Validation', query };
  });

  // ---- Layouts: Simple (short lists + drawer, the default), Dossier (split view), Tableau (grouped table), Analyse (queue by gravity + per-anomaly analysis) ----
  protected readonly viewMode = signal<ValidationViewMode>(this.workspaceProfile.validationViewMode());
  protected readonly search = signal('');
  protected readonly siteId = signal<number | null>(null);
  protected readonly sites = signal<{ id: number; nom: string }[]>([]);
  /** Every compliant (anomaly-free) pending demande and their total montant — « Valider les 8 · 214 500 FCFA ». */
  private readonly readyIdsRaw = signal<number[]>([]);
  private readonly readyTotalRaw = signal<number | null>(null);
  protected readonly readyIds = computed(() => {
    const pending = this.pendingDecisionIds();
    return pending.size === 0 ? this.readyIdsRaw() : this.readyIdsRaw().filter((id) => !pending.has(id));
  });
  protected readonly readyTotal = computed(() => {
    const total = this.readyTotalRaw();
    const pending = this.pendingDecisionIds();
    if (total === null || pending.size === 0) return total;
    if (this.readyIds().length === 0) return 0;
    const hidden = this.allRows().filter((r) => pending.has(r.id) && !(r.anomalies?.length)).reduce((sum, r) => sum + r.montant, 0);
    return Math.max(0, Math.round((total - hidden) * 100) / 100);
  });
  protected readonly skeletonTableRows = Array.from({ length: 8 }, (_, i) => i);

  /** Single-slot preload cache for the next queue item's justificatifs (V1 — "précharger la demande suivante"). */
  private nextItemCache: FolderDocs | null = null;

  protected readonly lightboxOpen = signal(false);
  protected readonly lightboxUrl = signal<string | null>(null);
  protected readonly lightboxAlt = signal('');

  protected readonly rejectModalOpen = signal(false);
  protected readonly rejectModalDemande = signal<DemandeCarburant | null>(null);

  /** Reason picker shown before validating a demande that carries a haute anomaly. */
  protected readonly validateModalOpen = signal(false);
  protected readonly validateModalDemande = signal<DemandeCarburant | null>(null);

  // ---- Multi-select + batch (V3) ----
  protected readonly selectedIds = signal<Set<number>>(new Set());
  protected readonly selectableRows = computed(() => this.rows().filter((r) => !(r.anomalies?.length)));
  /** Counts over the WHOLE pending queue (server), not just the 15 rows of the loaded page (audit B-22). */
  private readonly serverCounts = signal<{ toutes: number; sans_anomalie: number; avec_anomalie: number } | null>(null);
  /** "Sélectionner tout" is capped server-side (pendingCompliantIds) — never more than this many at once. */
  private static readonly SELECT_ALL_LIMIT = 200;
  protected readonly selectAllTarget = computed(() =>
    Math.min(this.serverCounts()?.sans_anomalie ?? this.selectableRows().length, ValidationComponent.SELECT_ALL_LIMIT)
  );
  protected readonly allSelectableSelected = computed(() => {
    const target = this.selectAllTarget();
    return target > 0 && this.selectedIds().size >= target;
  });

  // V8 — segmented filter + sort, both applied by the server over the WHOLE queue (a client-side
  // sort only ever reordered the 15 loaded rows). selectableRows/allSelectableSelected above
  // deliberately stay on the full rows() — batch selection is a "select N compatible" action
  // over the whole loaded set, not just whatever the filter happens to be showing.
  protected readonly queueFilter = signal<'toutes' | 'sans_anomalie' | 'avec_anomalie'>('toutes');
  protected readonly sortBy = signal<QueueSort>('date_asc');

  protected readonly queueCounts = computed(() => {
    const server = this.serverCounts();
    if (server) {
      const { sans, avec } = this.countCategories(this.pendingDecisionIds());
      return { toutes: server.toutes - sans - avec, sans_anomalie: server.sans_anomalie - sans, avec_anomalie: server.avec_anomalie - avec };
    }
    // Offline snapshot (no counts saved): fall back to the loaded page.
    const rows = this.rows();
    const withAnomalie = rows.filter((r) => (r.anomalies?.length ?? 0) > 0).length;
    return { toutes: rows.length, sans_anomalie: rows.length - withAnomalie, avec_anomalie: withAnomalie };
  });

  /** Chip click: the filter is applied by the server (page 1 of the filtered queue). */
  protected setQueueFilter(filter: 'toutes' | 'sans_anomalie' | 'avec_anomalie'): void {
    if (this.queueFilter() === filter) return;
    this.queueFilter.set(filter);
    this.page = 1;
    this.selectedId.set(null);
    this.load();
  }

  /** Sort menu: the server re-orders the whole queue, back to page 1. */
  protected setSort(sort: QueueSort): void {
    if (this.sortBy() === sort) return;
    this.sortBy.set(sort);
    this.page = 1;
    this.selectedId.set(null);
    this.load();
  }

  /** What the queue actually shows — moveSelection()/preloadNext() navigate this view,
   * so J/K and auto-advance follow what's visually on screen. Filter and sort are both
   * server-side (see setQueueFilter / setSort), so it is the loaded page as is. */
  protected readonly displayedRows = computed(() => this.rows());

  private page = 1;

  /** F1 — auto-retry: reload once the browser comes back online while this screen is
   * still showing a stale cached snapshot, instead of leaving it stale until the user
   * manually refreshes. */
  private readonly reconnectEffect = effect(() => {
    if (this.networkStatus.online() && this.networkStatus.staleScreens().has(OFFLINE_CACHE_KEY)) {
      this.load({ silent: true });
    }
  });

  ngOnInit(): void {
    if (this.viewMode() === 'tableau') {
      this.siteService.list().subscribe({ next: (sites) => this.sites.set(sites.map((s) => ({ id: s.id, nom: s.nom }))), error: () => {} });
    }
    // Deep link ?demande=<id> opens the queue on that demande (audit B-09).
    const focus = Number(this.route.snapshot.queryParamMap.get('demande'));
    this.pendingFocusId = Number.isInteger(focus) && focus > 0 ? focus : null;
    this.load();
  }

  /**
   * Selects the demande the user asked to examine, even when it isn't on the page just loaded
   * (220 pending, 15 per page). A demande that is no longer pending is reported instead of
   * silently showing another one.
   */
  private focusDemande(id: number, pageRows: DemandeCarburant[]): void {
    const inPage = pageRows.find((r) => r.id === id);
    if (inPage) {
      this.selectedId.set(null);
      this.selectRow(inPage);
      return;
    }
    if (this.viewMode() !== 'simple' && this.displayedRows().length > 0) {
      this.selectRow(this.displayedRows()[0]);
    }
    this.demandeService.get(id).subscribe({
      next: (demande) => {
        if (demande.statut !== StatutDemande.EnAttente) {
          this.notifications.info('Cette demande a déjà été traitée.');
          return;
        }
        this.allRows.update((rows) => [demande, ...rows.filter((r) => r.id !== demande.id)]);
        this.selectedId.set(null);
        this.selectRow(demande);
      },
    });
  }

  ngOnDestroy(): void {
    this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    if (target?.isContentEditable) return;
    if (this.processingId() !== null || event.repeat) return;

    switch (event.key.toLowerCase()) {
      case 'v': {
        const row = this.selectedRow();
        if (row) this.approve(row);
        break;
      }
      case 'r': {
        const row = this.selectedRow();
        if (row) this.reject(row);
        break;
      }
      case 'j':
        if (this.viewMode() !== 'simple' || this.selectedId() !== null) this.moveSelection(1);
        break;
      case 'k':
        if (this.viewMode() !== 'simple' || this.selectedId() !== null) this.moveSelection(-1);
        break;
    }
  }

  private moveSelection(delta: 1 | -1): void {
    const rows = this.displayedRows();
    if (rows.length === 0) return;
    const currentIndex = rows.findIndex((r) => r.id === this.selectedId());
    const nextIndex = Math.min(Math.max(currentIndex + delta, 0), rows.length - 1);
    this.selectRow(rows[nextIndex]);
  }

  /** The price was corrected or a missing chauffeur/véhicule linked in the dossier: re-read the queue (rows, pills, counts) and the selection. */
  protected refreshSelected(): void {
    this.load({ silent: true });
  }

  protected retry(): void {
    this.load();
  }

  /**
   * An approve advances the selection to the next demande immediately (undo window), so a
   * double-click / key repeat used to land a SECOND approval on the demande that had just
   * become visible — validating one the user never looked at (audit B-11). Any decision
   * within this window of the previous one is ignored.
   */
  private decisionCooldown(): boolean {
    const now = Date.now();
    if (now - this.lastDecisionAt < 800) return true;
    this.lastDecisionAt = now;
    return false;
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected selectRow(demande: DemandeCarburant): void {
    if (this.selectedId() === demande.id) return;
    this.selectedId.set(demande.id);
    this.selectedDemandeDetail.set(null);
    this.demandeService.get(demande.id).subscribe((detail) => {
      if (this.selectedId() === demande.id) {
        this.selectedDemandeDetail.set(detail);
      }
    });

    if (this.nextItemCache?.demandeId === demande.id) {
      this.photoCompteurUrl.set(this.nextItemCache.photoCompteurUrl);
      this.photoFactureUrl.set(this.nextItemCache.photoFactureUrl);
      this.dynamicDocumentUrls.set(this.nextItemCache.dynamicUrls);
      this.photoCompteurLoading.set(false);
      this.photoFactureLoading.set(false);
      this.nextItemCache = null;
    } else {
      this.revokeDocumentUrls();
      this.loadDocsFor(demande, (url) => this.photoCompteurUrl.set(url), (url) => this.photoFactureUrl.set(url), (map) => this.dynamicDocumentUrls.set(map), this.photoCompteurLoading, this.photoFactureLoading);
    }

    if (this.viewMode() !== 'simple') {
      this.preloadNext(demande);
    }
  }

  private preloadNext(current: DemandeCarburant): void {
    const rows = this.displayedRows();
    const index = rows.findIndex((r) => r.id === current.id);
    const next = index >= 0 ? rows[index + 1] : undefined;
    if (!next || this.nextItemCache?.demandeId === next.id) return;

    const cache: FolderDocs = { demandeId: next.id, photoCompteurUrl: null, photoFactureUrl: null, dynamicUrls: new Map() };
    this.nextItemCache = cache;

    if (next.photoCompteurFichierId) {
      this.fichierService.fetchBlob(next.photoCompteurFichierId).subscribe((blob) => {
        if (this.nextItemCache !== cache) return;
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        cache.photoCompteurUrl = url;
      });
    }
    if (next.photoFactureFichierId) {
      this.fichierService.fetchBlob(next.photoFactureFichierId).subscribe((blob) => {
        if (this.nextItemCache !== cache) return;
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        cache.photoFactureUrl = url;
      });
    }
    for (const document of next.documents ?? []) {
      this.fichierService.fetchBlob(document.fichierId).subscribe((blob) => {
        if (this.nextItemCache !== cache) return;
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        cache.dynamicUrls = new Map(cache.dynamicUrls).set(document.documentTypeId, url);
      });
    }
  }

  private loadDocsFor(
    demande: DemandeCarburant,
    setCompteur: (url: string) => void,
    setFacture: (url: string) => void,
    setDynamic: (map: Map<number, string>) => void,
    compteurLoading = this.photoCompteurLoading,
    factureLoading = this.photoFactureLoading
  ): void {
    if (demande.photoCompteurFichierId) {
      compteurLoading.set(true);
      this.fichierService.fetchBlob(demande.photoCompteurFichierId).subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        setCompteur(url);
        compteurLoading.set(false);
      });
    }
    if (demande.photoFactureFichierId) {
      factureLoading.set(true);
      this.fichierService.fetchBlob(demande.photoFactureFichierId).subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        setFacture(url);
        factureLoading.set(false);
      });
    }
    let dynamicMap = new Map<number, string>();
    for (const document of demande.documents ?? []) {
      this.fichierService.fetchBlob(document.fichierId).subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        dynamicMap = new Map(dynamicMap).set(document.documentTypeId, url);
        setDynamic(dynamicMap);
      });
    }
  }

  protected approve(demande: DemandeCarburant): void {
    if (this.blockIfOffline()) {
      return;
    }
    if (this.processingId() !== null || this.decisionCooldown()) {
      return;
    }

    // A demande carrying a haute-severity anomaly goes through the reason modal first — see confirmValidate().
    if (demande.anomalies?.some((a) => a.severite === 'haute')) {
      this.validateModalDemande.set(demande);
      this.validateModalOpen.set(true);
      return;
    }

    this.scheduleDecision([demande.id], `Demande « ${demande.matricule} » validée`, () => this.demandeService.validateDemande(demande.id, {}));
  }

  protected closeValidateModal(): void {
    this.validateModalOpen.set(false);
    this.validateModalDemande.set(null);
  }

  /** Reason picked in the modal: same flow as every other decision — the row leaves at once, « Annuler » holds the real POST. */
  protected confirmValidate(payload: ValidateDemandePayload): void {
    const demande = this.validateModalDemande();
    if (!demande) return;
    this.closeValidateModal();
    this.scheduleDecision([demande.id], `Demande « ${demande.matricule} » validée`, () => this.demandeService.validateDemande(demande.id, payload));
  }

  protected reject(demande: DemandeCarburant): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.rejectModalDemande.set(demande);
    this.rejectModalOpen.set(true);
  }

  protected closeRejectModal(): void {
    this.rejectModalOpen.set(false);
    this.rejectModalDemande.set(null);
  }

  protected confirmReject(payload: RejectDemandePayload): void {
    const demande = this.rejectModalDemande();
    if (!demande) return;
    this.closeRejectModal();
    this.scheduleDecision([demande.id], `Demande « ${demande.matricule} » rejetée`, () => this.demandeService.reject(demande.id, payload));
  }

  /**
   * The one flow every decision of this screen goes through (valider, valider une anomalie haute, rejeter, tout valider):
   * the demande(s) leave the lists at once, an « Annuler » toast keeps the real request back for a few seconds, and only
   * then is it sent (the technicien is notified at that moment). Undo puts them back; a failure puts them back too.
   */
  private scheduleDecision<T>(ids: number[], message: string, run: () => Observable<T>, onSuccess?: (result: T) => void): void {
    this.moveSelectionAway(ids);
    this.pendingDecisionIds.update((pending) => new Set([...pending, ...ids]));
    this.selectedIds.update((selected) => new Set([...selected].filter((id) => !ids.includes(id))));
    this.decidedCount.update((n) => n + ids.length);

    const restore = () => {
      this.pendingDecisionIds.update((pending) => new Set([...pending].filter((id) => !ids.includes(id))));
      this.decidedCount.update((n) => Math.max(0, n - ids.length));
    };

    this.undoToast.showUndo({
      message,
      key: `validation-${ids.length === 1 ? ids[0] : `batch-${ids[0]}-${ids.length}`}`,
      // A batch gets a longer « Annuler » window: undoing 76 decisions must not be a race.
      durationMs: ids.length > 1 ? 15000 : 8000,
      onExpire: () => {
        run().subscribe({
          next: (result) => {
            this.dropDecided(ids);
            onSuccess?.(result);
            this.load({ silent: true });
            this.badges.refreshPending();
          },
          error: () => {
            // The global HTTP interceptor already toasted the reason (e.g. « already processed » by another validator).
            restore();
            this.load({ silent: true });
          },
        });
      },
      onUndo: restore,
    });
  }

  /** The decided row was the open one: close the drawer (Simple) or open the row that takes its place (the queue views). */
  private moveSelectionAway(ids: number[]): void {
    const current = this.selectedId();
    if (current === null || !ids.includes(current)) return;
    if (this.viewMode() === 'simple') {
      this.selectedId.set(null);
      return;
    }
    const list = this.displayedRows();
    const index = list.findIndex((r) => r.id === current);
    const remaining = list.filter((r) => !ids.includes(r.id));
    const next = list.slice(index + 1).find((r) => !ids.includes(r.id)) ?? remaining[remaining.length - 1];
    if (next) {
      this.selectRow(next);
    } else {
      this.selectedId.set(null);
    }
  }

  /** The request went through: drop the rows for good and keep the counters right until the reload lands. */
  private dropDecided(ids: number[]): void {
    const set = new Set(ids);
    const { sans, avec } = this.countCategories(set);
    const readyMontant = this.allRows().filter((r) => set.has(r.id) && !(r.anomalies?.length)).reduce((sum, r) => sum + r.montant, 0);
    this.serverCounts.update((c) => (c ? { toutes: c.toutes - sans - avec, sans_anomalie: c.sans_anomalie - sans, avec_anomalie: c.avec_anomalie - avec } : c));
    this.readyIdsRaw.update((list) => list.filter((id) => !set.has(id)));
    this.readyTotalRaw.update((total) => (total === null ? null : Math.max(0, Math.round((total - readyMontant) * 100) / 100)));
    this.allRows.update((rows) => rows.filter((r) => !set.has(r.id)));
    this.pendingDecisionIds.update((pending) => new Set([...pending].filter((id) => !set.has(id))));
  }

  /** How many of these (loaded) demandes carry no anomaly / at least one — the queue counters' categories. */
  private countCategories(ids: ReadonlySet<number>): { sans: number; avec: number } {
    let sans = 0;
    let avec = 0;
    if (ids.size === 0) return { sans, avec };
    for (const row of this.allRows()) {
      if (!ids.has(row.id)) continue;
      if (row.anomalies?.length) avec++;
      else sans++;
    }
    return { sans, avec };
  }

  // ---- Multi-select + batch (V3) ----

  protected toggleSelection(id: number): void {
    this.selectedIds.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected toggleSelectAll(): void {
    if (this.allSelectableSelected()) {
      this.selectedIds.set(new Set());
      return;
    }
    // Every compliant pending demande of the queue, not just this page's (audit B-22) — ids come
    // from the server, and validateBatch() re-checks each one, so a stale list can't over-validate.
    this.demandeService.pendingCompliantIds().subscribe({
      next: (result) => this.selectedIds.set(new Set(result.ids)),
      error: () => this.selectedIds.set(new Set(this.selectableRows().map((r) => r.id))),
    });
  }

  protected clearSelection(): void {
    this.selectedIds.set(new Set());
  }

  protected validateSelection(): void {
    if (this.blockIfOffline()) {
      return;
    }
    const ids = [...this.selectedIds()];
    if (ids.length === 0) return;

    this.scheduleDecision(ids, `${ids.length} demande(s) validée(s)`, () => this.demandeService.validateBatch(ids), (result) => {
      this.notifications.success(this.summarize(result));
      // Demandes the server skipped (anomaly appeared, already treated) were not decided here.
      this.decidedCount.update((n) => Math.max(0, n - result.skipped.length));
    });
  }

  private summarize(result: BatchValidateResult): string {
    const parts = [`${result.validated.length} validée(s).`];
    if (result.skipped.length > 0) {
      const hasAnomalies = result.skipped.filter((s) => s.reason === 'has_anomalies').length;
      const other = result.skipped.length - hasAnomalies;
      if (hasAnomalies > 0) parts.push(`${hasAnomalies} ignorée(s) (anomalie détectée).`);
      if (other > 0) parts.push(`${other} ignorée(s) (déjà traitée(s)).`);
    }
    return parts.join(' ');
  }

  protected openLightbox(url: string, alt: string): void {
    this.lightboxUrl.set(url);
    this.lightboxAlt.set(alt);
    this.lightboxOpen.set(true);
  }

  protected closeLightbox(): void {
    this.lightboxOpen.set(false);
  }

  private revokeDocumentUrls(): void {
    for (const url of this.activeObjectUrls) {
      URL.revokeObjectURL(url);
    }
    this.activeObjectUrls = [];
    this.photoCompteurUrl.set(null);
    this.photoFactureUrl.set(null);
    this.photoCompteurLoading.set(false);
    this.photoFactureLoading.set(false);
    this.dynamicDocumentUrls.set(new Map());
  }

  /** Bloc 3 PWA — explicit message rather than a silent failure once a write action is attempted while serving the offline snapshot. */
  private blockIfOffline(): boolean {
    if (this.offlineMode()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.offlineMode();
  }

  // ---- Layout switch + the Tableau / Analyse data ----

  protected setViewMode(mode: ValidationViewMode): void {
    if (this.viewMode() === mode) return;
    this.viewMode.set(mode);
    // Remembered per user; a failed save only means the choice is not kept for next time.
    this.workspaceProfile.updateValidationViewMode(mode).subscribe({ error: () => {} });
    this.page = 1;
    // The other views keep a row selected; in the simple view that selection is an open drawer.
    if (mode === 'simple') this.selectedId.set(null);
    if (mode === 'tableau' && this.sites().length === 0) {
      this.siteService.list().subscribe({ next: (sites) => this.sites.set(sites.map((s) => ({ id: s.id, nom: s.nom }))), error: () => {} });
    }
    this.load();
  }

  protected onSearch(value: string): void {
    if (this.search() === value) return;
    this.search.set(value);
    this.load({ silent: true });
  }

  protected onSiteFilter(siteId: number | null): void {
    if (this.siteId() === siteId) return;
    this.siteId.set(siteId);
    this.load({ silent: true });
  }

  /** Tableau: clicking the unfolded row folds it back (the selection and the unfolded row are the same thing). */
  protected onTableSelect(row: DemandeCarburant): void {
    if (this.selectedId() === row.id) {
      this.selectedId.set(null);
      return;
    }
    this.selectRow(row);
  }

  protected onViewApprove(event: { row: DemandeCarburant }): void {
    this.approve(event.row);
  }

  /** The ready group's checkbox: all of them, or none. */
  protected toggleAllReady(): void {
    this.selectedIds.set(this.readyIds().every((id) => this.selectedIds().has(id)) ? new Set() : new Set(this.readyIds()));
  }

  /** Analyse: « Valider les N » validates every anomaly-free demande of the queue. */
  protected validateReady(): void {
    const ids = this.readyIds();
    if (ids.length === 0) return;
    // One click decides on many demandes at once: say how many and how much before doing it.
    const total = this.readyTotal();
    const amount = total === null ? '' : `, soit ${new Intl.NumberFormat('fr-FR').format(total)} FCFA`;
    this.confirmDialog
      .confirm({
        title: ids.length === 1 ? 'Valider cette demande ?' : `Valider ${ids.length} demandes d'un coup ?`,
        message: `${ids.length === 1 ? 'Une demande sans anomalie sera validée' : `${ids.length} demandes sans anomalie seront validées`}${amount}. Vous pourrez annuler pendant quelques secondes.`,
        confirmLabel: ids.length === 1 ? 'Valider' : `Valider les ${ids.length}`,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.selectedIds.set(new Set(ids));
        this.validateSelection();
      });
  }

  /** Tableau / Analyse list the whole queue at once: the demandes with anomalies and the ready ones, by gravity. */
  private loadGroups(options?: { silent?: boolean }): void {
    if (!options?.silent) {
      this.loading.set(true);
    }
    const common = {
      per_page: 100,
      metrics: true,
      sort: 'date' as const,
      direction: 'asc' as const,
      search: this.search() || undefined,
      site_id: this.siteId() ?? undefined,
    };
    const scope = { search: this.search() || undefined, site_id: this.siteId() ?? undefined };

    forkJoin({
      avec: this.demandeService.pendingList({ ...common, anomalie: 'avec' }),
      sans: this.demandeService.pendingList({ ...common, anomalie: 'sans' }),
      ready: this.demandeService.pendingCompliantIds(scope),
    }).subscribe({
      next: ({ avec, sans, ready }) => {
        this.loadError.set(false);
        this.serverCounts.set(avec.counts ?? null);
        this.allRows.set(orderByGravity([...avec.data, ...sans.data]));
        this.meta.set(null);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.readyIdsRaw.set(ready.ids);
        this.readyTotalRaw.set(ready.montantTotal);
        // The table pre-checks the ready group (uncheck to leave one out); the analysis validates it as a whole.
        this.selectedIds.set(this.viewMode() === 'tableau' ? new Set(ready.ids) : new Set());
        this.applySelectionAfterLoad(this.rows());
      },
      error: () => {
        this.loading.set(false);
        if (this.rows().length === 0) this.loadError.set(true);
      },
    });
  }

  /** Same rule as the Dossier view: honour a deep link, keep the current selection, else open the first row. */
  private applySelectionAfterLoad(rows: DemandeCarburant[]): void {
    const focusId = this.pendingFocusId;
    this.pendingFocusId = null;
    const stillSelected = rows.find((r) => r.id === this.selectedId());
    if (focusId !== null) {
      this.focusDemande(focusId, rows);
    } else if (stillSelected) {
      // Row content may have changed (e.g. after a single-item action); re-fetch its docs.
      this.selectedId.set(null);
      this.selectRow(stillSelected);
    } else if (this.viewMode() !== 'simple' && this.displayedRows().length > 0) {
      // The simple view opens nothing by itself: its drawer only opens on « Voir ».
      this.selectRow(this.displayedRows()[0]);
    } else {
      this.selectedId.set(null);
    }
  }

  private load(options?: { silent?: boolean }): void {
    if (this.viewMode() !== 'dossier') {
      this.loadGroups(options);
      return;
    }
    if (!options?.silent) {
      this.loading.set(true);
    }
    const filter = this.queueFilter();
    const anomalie = filter === 'sans_anomalie' ? 'sans' : filter === 'avec_anomalie' ? 'avec' : undefined;
    const { sort, direction } = QUEUE_SORT_PARAMS[this.sortBy()];
    this.demandeService.pendingList({ page: this.page, per_page: 15, anomalie, sort, direction }).subscribe({
      next: (response) => {
        this.loadError.set(false);
        this.serverCounts.set(response.counts ?? null);
        this.allRows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
        this.offlineCache.save<ValidationListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
        this.selectedIds.set(new Set());

        // V8 — picks from the currently filtered/sorted view, not the raw list, so the folder never lands
        // on a demande the queue itself isn't showing.
        this.applySelectionAfterLoad(response.data);
      },
      error: (err) => {
        this.loading.set(false);
        const snapshot = isNetworkFailure(err) ? this.offlineCache.get<ValidationListSnapshot>(OFFLINE_CACHE_KEY) : null;
        if (!snapshot) {
          // No snapshot to fall back on: show an error state, not the "all processed" empty one.
          if (this.rows().length === 0) this.loadError.set(true);
          return;
        }
        this.allRows.set(snapshot.data.rows);
        this.meta.set(snapshot.data.meta);
        this.offlineMode.set(true);
        this.offlineSyncedAt.set(snapshot.syncedAt);
        this.networkStatus.markScreenStale(OFFLINE_CACHE_KEY, snapshot.syncedAt);
      },
    });
  }
}
