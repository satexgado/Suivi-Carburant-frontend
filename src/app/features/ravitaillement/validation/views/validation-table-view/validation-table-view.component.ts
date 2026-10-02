import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DemandeCarburant } from '../../../../../core/models/ravitaillement/demande-carburant.model';
import { DemandeNavState } from '../../../../../core/models/ravitaillement/demande-nav-state.model';
import { Anomalie, AnomalyType } from '../../../../../core/models/ravitaillement/anomalie.model';
import { FcfaPipe } from '../../../../../shared';
import { orderByGravity, severityRank } from '../validation-order.util';

type GroupKey = 'examiner' | 'pretes';

const SHORT_LABELS: Record<AnomalyType, string> = {
  [AnomalyType.KmRegression]: 'Km en régression',
  [AnomalyType.MissingInvoice]: 'Facture manquante',
  [AnomalyType.MissingOdometerPhoto]: 'Photo compteur manquante',
  [AnomalyType.AmountOverCeiling]: 'Plafond dépassé',
  [AnomalyType.HighConsumption]: 'Conso. anormale',
  [AnomalyType.ConcurrentZones]: 'Deux zones le même jour',
};

const PAGE = 5;

/**
 * « Tableau » layout of the Validation screen: one table with two collapsible groups — « À examiner » (demandes with
 * an anomaly, haute first) and « Prêtes à valider » (none, pre-checked for the batch) — and a row that unfolds in
 * place with the anomaly sentence, the context line and the decision buttons. Presentational: data, selection and
 * every decision stay in ValidationComponent (undo window, confirmation, cooldown…).
 */
@Component({
  selector: 'app-validation-table-view',
  imports: [DatePipe, RouterLink, FcfaPipe],
  templateUrl: './validation-table-view.component.html',
  styleUrl: './validation-table-view.component.scss',
})
export class ValidationTableViewComponent {
  /** The whole queue (already ordered by gravity — see orderByGravity). */
  readonly rows = input.required<DemandeCarburant[]>();
  readonly selectedId = input<number | null>(null);
  readonly selectedIds = input<ReadonlySet<number>>(new Set());
  /** Server total of the ready demandes' montant — shown when the whole ready set is checked. */
  readonly readyTotal = input<number | null>(null);
  readonly readyCount = input(0);
  readonly processingId = input<number | null>(null);
  /** show() of the selected demande (author name for the context line). */
  readonly detail = input<DemandeCarburant | null>(null);
  readonly photoCompteurUrl = input<string | null>(null);
  readonly photoFactureUrl = input<string | null>(null);
  readonly fullState = input<DemandeNavState>({ from: 'validation', label: 'Validation' });
  readonly search = input('');
  readonly siteId = input<number | null>(null);
  readonly sites = input<{ id: number; nom: string }[]>([]);

  readonly select = output<DemandeCarburant>();
  readonly toggleSelect = output<number>();
  readonly toggleAllReady = output<void>();
  readonly approve = output<{ row: DemandeCarburant; motif?: string }>();
  readonly reject = output<DemandeCarburant>();
  readonly validateBatch = output<void>();
  readonly searchChange = output<string>();
  readonly siteChange = output<number | null>();
  readonly enlarge = output<{ url: string; alt: string }>();

  protected readonly collapsed = signal<ReadonlySet<GroupKey>>(new Set());
  private readonly limits = signal<Record<GroupKey, number>>({ examiner: PAGE, pretes: PAGE });
  protected readonly motif = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly examiner = computed(() => orderByGravity(this.rows().filter((r) => severityRank(r) < 2)));
  protected readonly pretes = computed(() => this.rows().filter((r) => severityRank(r) === 2));

  protected readonly groups = computed(() => [
    { key: 'examiner' as GroupKey, title: 'À examiner', hint: 'gravité haute d\'abord', rows: this.examiner(), count: this.examiner().length },
    { key: 'pretes' as GroupKey, title: 'Prêtes à valider', hint: 'aucune anomalie, toutes sous le plafond', rows: this.pretes(), count: this.readyCount() || this.pretes().length },
  ]);

  protected readonly allReadyChecked = computed(() => this.pretes().length > 0 && this.pretes().every((r) => this.selectedIds().has(r.id)));

  /** Count and montant of the checked ready demandes — the label of the batch button. */
  protected readonly batch = computed(() => {
    const checked = this.pretes().filter((r) => this.selectedIds().has(r.id));
    const wholeSet = this.readyTotal() !== null && this.selectedIds().size === this.readyCount();
    const montant = wholeSet ? this.readyTotal()! : checked.reduce((sum, r) => sum + r.montant, 0);
    return { count: this.selectedIds().size, montant };
  });

  constructor() {
    // A different row unfolded: its motif draft starts empty; and a row reached with J/K inside a "Afficher les N autres"
    // fold opens that fold.
    effect(() => {
      const id = this.selectedId();
      untracked(() => {
        this.motif.set('');
        for (const group of this.groups()) {
          const index = group.rows.findIndex((r) => r.id === id);
          if (index >= this.limits()[group.key]) {
            this.limits.update((limits) => ({ ...limits, [group.key]: group.rows.length }));
          }
        }
      });
    });
  }

  protected visible(group: { key: GroupKey; rows: DemandeCarburant[] }): DemandeCarburant[] {
    return group.rows.slice(0, this.limits()[group.key]);
  }

  protected hiddenCount(group: { key: GroupKey; rows: DemandeCarburant[] }): number {
    return Math.max(0, group.rows.length - this.limits()[group.key]);
  }

  protected showAll(key: GroupKey): void {
    this.limits.update((limits) => ({ ...limits, [key]: Number.MAX_SAFE_INTEGER }));
  }

  protected toggleGroup(key: GroupKey): void {
    this.collapsed.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected topAnomaly(row: DemandeCarburant): Anomalie | null {
    const anomalies = row.anomalies ?? [];
    return anomalies.find((a) => a.severite === 'haute') ?? anomalies[0] ?? null;
  }

  protected shortLabel(anomalie: Anomalie): string {
    return SHORT_LABELS[anomalie.type] ?? anomalie.label;
  }

  protected hasHaute(row: DemandeCarburant): boolean {
    return (row.anomalies ?? []).some((a) => a.severite === 'haute');
  }

  protected plafondTone(percent: number | null | undefined): 'ok' | 'warn' | 'over' {
    if (percent === null || percent === undefined) return 'ok';
    return percent > 100 ? 'over' : percent >= 85 ? 'warn' : 'ok';
  }

  protected fill(percent: number | null | undefined): number {
    return Math.min(100, Math.max(0, percent ?? 0));
  }

  protected consumptionAlert(row: DemandeCarburant): boolean {
    const metrics = row.metrics;
    return !!metrics && metrics.consommation !== null && metrics.seuilConsommation !== null && metrics.consommation > metrics.seuilConsommation;
  }

  protected onSearch(value: string): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.searchChange.emit(value.trim()), 300);
  }

  protected onSite(value: string): void {
    this.siteChange.emit(value === '' ? null : Number(value));
  }

  protected onApprove(row: DemandeCarburant): void {
    const motif = this.motif().trim();
    if (this.hasHaute(row) && !motif) return;
    this.approve.emit({ row, motif: motif || undefined });
    this.motif.set('');
  }

  protected onToggle(event: Event, id: number): void {
    event.stopPropagation();
    this.toggleSelect.emit(id);
  }
}