import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { Router } from '@angular/router';
import { DemandesService } from '../../demandes/demandes.service';
import { DemandeMateriel, FileTraitement, TraitementCompteurs, Urgence, URGENCE_LABELS } from '../../../../core/models/achats/demande-materiel.model';
import { DemandeNavState } from '../../../../core/models/ravitaillement/demande-nav-state.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DemandeAction, DemandeActionDrawerComponent } from '../../demandes/drawers/demande-action-drawer.component';
import { FcfaPipe } from '../../../../shared/pipes/fcfa.pipe';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { DsAvatarComponent } from '../../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { narrowScreen } from '../narrow-screen';
import { STAGES, actionKind, agoLabel, ageDays, closable, daysLabel, stageIndex, stageLabel, stageSegments, statutPill, waitDays } from '../traitement.util';
import type { Queue } from '../traitement.component';

type Tab = 'toutes' | FileTraitement;

interface Primary {
  label: string;
  icon: string;
  /** The side panel the action opens (or the confirmation of the closing). */
  action: DemandeAction | 'cloturer';
  tone: 'primary' | 'warning';
  hint: string;
}

interface StepView {
  label: string;
  state: 'done' | 'current' | 'todo';
  note: string;
}

const PAGE_SIZE = 50;

/**
 * « Traitement » › Par demande: every request waiting on the caller in one table (progress bar, urgency, estimate, status) and, on
 * the right, the summary of the selected one with the action it waits for. The action itself is done in « Par file »
 * (a click on the main button opens it there, on this request); « Ouvrir » is the full page.
 */
@Component({
  selector: 'app-par-demande',
  imports: [LoadErrorComponent, DatePipe, DecimalPipe, LowerCasePipe, FcfaPipe, EmptyStateComponent, DsAvatarComponent, DsBadgeComponent, DemandeActionDrawerComponent],
  templateUrl: './par-demande.component.html',
  styleUrl: './par-demande.component.scss',
})
export class ParDemandeComponent {
  private readonly service = inject(DemandesService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly queues = input.required<Queue[]>();
  readonly counts = input.required<TraitementCompteurs>();
  readonly search = input('');
  readonly sort = input<'asc' | 'desc' | 'urgence'>('asc');
  readonly urgence = input<Urgence | ''>('');
  readonly projet = input<number | ''>('');
  /** The projects of the list, for the filter of the toolbar. */
  readonly projets = output<{ id: number; nom: string }[]>();
  /** A decision changed the queues: the counters must be read again. */
  readonly changed = output<void>();
  /** Narrow screens: a request is open full screen (the parent hides its toolbar meanwhile). */
  readonly detailOpen = output<boolean>();

  protected readonly narrow = narrowScreen();
  protected readonly mobileDetail = signal(false);
  protected readonly urgenceLabels = URGENCE_LABELS;
  protected readonly stages = STAGES;
  protected readonly tab = signal<Tab>('toutes');
  protected readonly rows = signal<DemandeMateriel[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly selectedId = signal<number | null>(null);
  /** The selected request as the detail endpoint gives it (history included: « en cours depuis… »). */
  protected readonly detail = signal<DemandeMateriel | null>(null);
  protected readonly loadingDetail = signal(false);
  /** The side panel open on the selected request (every action of the request, without leaving the table). */
  protected readonly drawer = signal<DemandeAction | null>(null);
  protected readonly busy = signal(false);
  private loadSeq = 0;

  protected readonly showPrices = computed(() => this.rows().some((r) => r.totalEstime !== undefined) || this.detail()?.totalEstime !== undefined);

  protected readonly tabs = computed<{ key: Tab; label: string; count: number }[]>(() => [
    { key: 'toutes', label: 'Toutes', count: this.counts().total },
    ...this.queues().map((q) => ({ key: q.key as Tab, label: q.label, count: this.counts().files[q.key] ?? 0 })),
  ]);

  protected readonly steps = computed<StepView[]>(() => {
    const d = this.detail();
    if (!d) return [];
    const index = stageIndex(d);
    const since = waitDays({ createdAt: d.createdAt, derniereActionAt: [...(d.evenements ?? [])].pop()?.createdAt ?? d.derniereActionAt });
    return STAGES.map((label, i): StepView => {
      if (index < 0) return { label, state: 'todo', note: 'À venir' };
      if (i < index) return { label, state: 'done', note: 'Fait' };
      if (i === index) return { label, state: 'current', note: since === 0 ? 'En cours depuis aujourd’hui' : `En cours depuis ${since} j` };
      return { label, state: 'todo', note: 'À venir' };
    });
  });

  protected readonly primary = computed<Primary | null>(() => {
    const d = this.detail();
    if (!d) return null;
    switch (actionKind(d)) {
      case 'estimer':
        return { label: 'Estimer les prix', icon: 'fa-calculator', action: 'estimation', tone: 'primary', hint: 'Chaque article attend un prix unitaire de l’achat.' };
      case 'besoin':
        return { label: 'Valider le besoin', icon: 'fa-gavel', action: 'besoin', tone: 'primary', hint: 'Le besoin attend la décision du responsable.' };
      case 'prix':
        return {
          label: 'Décider du prix',
          icon: 'fa-gavel',
          action: 'prix',
          tone: 'primary',
          hint: d.totalEstime != null ? `Coût estimé de ${new Intl.NumberFormat('fr-FR').format(d.totalEstime)} FCFA, en attente de la direction.` : 'Le prix attend la décision de la direction.',
        };
      case 'commande':
        return { label: 'Passer la commande', icon: 'fa-shopping-cart', action: 'prix-reels', tone: 'primary', hint: 'Prix validé par la direction, commande pas encore passée.' };
      case 'livraison':
        if (closable(d)) return { label: 'Clôturer la demande', icon: 'fa-flag-checkered', action: 'cloturer', tone: 'warning', hint: 'Tous les articles sont traités : il ne reste qu’à clôturer.' };
        return { label: 'Enregistrer une livraison', icon: 'fa-truck', action: 'livraison', tone: 'warning', hint: `${d.livraison.livrees} livré${d.livraison.livrees > 1 ? 's' : ''} sur ${d.livraison.total}.` };
      default:
        return null;
    }
  });

  protected readonly canSendBack = computed(() => !!this.detail()?.can.decidePrix);
  protected readonly canReject = computed(() => !!this.detail() && (this.detail()!.can.decideBesoin || this.detail()!.can.decidePrix));
  protected readonly canAskPrecision = computed(() => !!this.detail()?.can.estimer);

  constructor() {
    // Any change of the tab or of the toolbar reloads the table.
    effect(() => {
      this.tab();
      this.search();
      this.sort();
      this.urgence();
      this.projet();
      untracked(() => this.reload());
    });
    effect(() => {
      const open = this.mobileDetail();
      untracked(() => this.detailOpen.emit(open));
    });
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
  }

  protected reload(keepSelection = false): void {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.failed.set(false);
    this.service
      .list({
        file: this.tab(),
        search: this.search() || undefined,
        urgence: this.urgence(),
        projet_id: this.projet(),
        sort: this.sort() === 'urgence' ? 'urgence' : 'created_at',
        direction: this.sort() === 'desc' ? 'desc' : 'asc',
        per_page: PAGE_SIZE,
      })
      .subscribe({
        next: (r) => {
          if (seq !== this.loadSeq) return;
          this.rows.set(r.data);
          this.total.set(r.meta.total);
          this.projets.emit(r.projets);
          this.loading.set(false);
          const keep = keepSelection ? r.data.find((d) => d.id === this.selectedId()) : undefined;
          // Wide: the first request is shown at once. Narrow: nothing opens until a card is tapped (the list comes first).
          const next = keep ?? (this.narrow() ? undefined : r.data[0]);
          if (next) this.select(next.id, keep !== undefined);
          else {
            this.selectedId.set(null);
            this.detail.set(null);
            this.mobileDetail.set(false);
          }
        },
        error: () => {
          if (seq !== this.loadSeq) return;
          this.loading.set(false);
          this.failed.set(true);
        },
      });
  }

  /** A tap on a row: on a narrow screen the request opens full screen. */
  protected pick(id: number): void {
    this.select(id);
    if (this.narrow()) this.mobileDetail.set(true);
  }

  protected closeDetail(): void {
    this.mobileDetail.set(false);
    this.selectedId.set(null);
    this.detail.set(null);
    this.drawer.set(null);
  }

  protected select(id: number, refresh = false): void {
    if (!refresh && this.selectedId() === id && this.detail()?.id === id) return;
    this.selectedId.set(id);
    this.drawer.set(null);
    this.loadingDetail.set(true);
    this.service.get(id).subscribe({
      next: (d) => {
        if (this.selectedId() !== id) return;
        this.detail.set(d);
        this.loadingDetail.set(false);
      },
      error: () => this.loadingDetail.set(false),
    });
  }

  // ---- row helpers ----

  protected segments = stageSegments;
  protected stageLabel = stageLabel;
  protected badge = statutPill;
  /** Days at the current step (since the last history entry). */
  protected waited = (d: DemandeMateriel): number => waitDays(d);
  /** Days since the request was made. */
  protected sinceCreation = (d: DemandeMateriel): number => ageDays(d.createdAt);
  protected daysLabel = daysLabel;
  protected agoLabel = agoLabel;
  /** The age chip only follows the requests that are already validated (waiting for the order or the delivery). */
  protected showAge(d: DemandeMateriel): boolean {
    return d.statut === 'validee' || d.statut === 'en_approvisionnement';
  }
  protected context(d: DemandeMateriel): string {
    return d.projet?.nom ?? d.site?.nom ?? '';
  }
  protected articlePrice(l: DemandeMateriel['lignes'][number]): number | null {
    const unit = l.prixReel ?? l.prixEstime;
    return unit == null ? null : unit * l.quantite;
  }

  // ---- actions ----

  /** The main button: the panel of the step the request waits on, or the confirmation of the closing. */
  protected doAct(): void {
    const p = this.primary();
    const d = this.detail();
    if (!p || !d) return;
    if (p.action === 'cloturer') {
      this.confirmDialog
        .confirm({ title: 'Clôturer la demande', message: `Clôturer ${d.numero} ? Plus aucune livraison ni aucun prix ne pourra être modifié.` })
        .subscribe((confirmed) => confirmed && this.cloturer(d));
      return;
    }
    this.drawer.set(p.action);
  }

  private cloturer(d: DemandeMateriel): void {
    this.busy.set(true);
    this.service.cloturer(d.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success('Demande clôturée.');
        this.afterAction();
      },
      error: () => this.busy.set(false),
    });
  }

  /** « Rejeter » belongs to the need for who decides it, to the price otherwise; « Renvoyer » is a price decision. */
  protected rejectAction(): DemandeAction {
    return this.detail()?.can.decideBesoin ? 'besoin' : 'prix';
  }

  /** An action was done in a side panel: the counters and the table are read again, the selection kept when it still exists. */
  protected afterAction(): void {
    this.drawer.set(null);
    this.changed.emit();
    this.reload(true);
  }

  protected open(): void {
    const d = this.detail();
    if (!d) return;
    const query: Record<string, string | number | boolean | undefined> = {
      file: this.tab(),
      urgence: this.urgence() || undefined,
      projet_id: this.projet() || undefined,
      search: this.search() || undefined,
      sort: this.sort() === 'urgence' ? 'urgence' : 'created_at',
      direction: this.sort() === 'desc' ? 'desc' : 'asc',
    };
    const state: DemandeNavState = { from: 'achats-demandes', label: 'Traitement', query };
    this.router.navigate(['/achats/demandes', d.id], { state });
  }

  /** Arrow keys walk through the table when the focus is not in a field. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const target = event.target as HTMLElement;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    const rows = this.rows();
    const index = rows.findIndex((r) => r.id === this.selectedId());
    const next = rows[index + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) {
      event.preventDefault();
      this.select(next.id);
    }
  }
}
