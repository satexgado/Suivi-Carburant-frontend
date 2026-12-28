import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApercuService } from '../apercu/apercu.service';
import { ApercuLinkDirective } from '../apercu/apercu-link.directive';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MaterielService } from '../materiel/materiel.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { DashboardAchats } from '../../../core/models/achats/materiel.model';
import { FR_MONTHS_SHORT, PeriodSelection, parseIso, resolvePeriod } from '../../../core/utils/period.util';
import { PeriodPillComponent } from '../../../shared/ui/period-pill/period-pill.component';
import { montantCourt } from '../materiel/par-projet/par-projet.util';
import { FcfaPipe } from '../../../shared/pipes/fcfa.pipe';

const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/**
 * « Tableau de bord achats » — what the purchases cost, where the requests are stuck and what is late, for a period and a project.
 * For whoever holds `materiel:prix` and sees every request. The server computes every figure; this screen only formats them.
 */
@Component({
  selector: 'app-achats-dashboard',
  imports: [LoadErrorComponent, ApercuLinkDirective, FormsModule, PeriodPillComponent, FcfaPipe],
  templateUrl: './achats-dashboard.component.html',
  styleUrl: './achats-dashboard.component.scss',
})
export class AchatsDashboardComponent {
  private readonly service = inject(MaterielService);
  private readonly apercuPanneau = inject(ApercuService);

  protected readonly period = signal<PeriodSelection>({ key: 'ym', year: new Date().getFullYear(), month: null });
  protected readonly projetId = signal<number | ''>('');
  protected readonly data = signal<DashboardAchats | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly exporting = signal(false);

  protected readonly resolved = computed(() => resolvePeriod(this.period()));
  protected readonly montantCourt = montantCourt;

  /** « Année 2026 · 1 janv. – 9 déc. · montants en FCFA ». */
  protected readonly sousTitre = computed(() => {
    const { from, to } = this.resolved();
    const sel = this.period();
    const today = new Date();
    const end = parseIso(to) ?? today;
    const last = end > today ? today : end;
    const first = parseIso(from);
    const label = sel.key === 'ym' ? (sel.month === null || sel.month === undefined ? `Année ${sel.year}` : `${FR_MONTHS_SHORT[sel.month]} ${sel.year}`) : 'Période choisie';
    const jour = (d: Date) => `${d.getDate() === 1 ? '1' : d.getDate()} ${FR_MONTHS_SHORT[d.getMonth()]}`;
    return `${label}${first ? ` · ${jour(first)} – ${jour(last)}` : ''} · montants en FCFA`;
  });

  /** The tallest month sets the scale of the chart. */
  protected readonly maxMois = computed(() => Math.max(1, ...(this.data()?.mois ?? []).map((m) => m.reel + m.valide)));
  protected readonly maxDelai = computed(() => Math.max(0.1, ...(this.data()?.delais.etapes ?? []).map((e) => e.jours ?? 0)));
  protected readonly etapeLaPlusLongue = computed(() => {
    const etapes = this.data()?.delais.etapes ?? [];
    return etapes.reduce<string | null>((best, e) => ((e.jours ?? 0) > (etapes.find((x) => x.cle === best)?.jours ?? 0) ? e.cle : best), null);
  });

  /** A click anywhere on a line of the order detail opens its request (the number keeps its own link, for the keyboard). */
  protected ouvrirDemande(event: MouseEvent, demandeId: number): void {
    if ((event.target as HTMLElement).closest('a, button')) return;
    this.apercuPanneau.ouvrir({ type: 'demande', id: demandeId });
  }

  constructor() {
    this.apercuPanneau
      .changed$.pipe(takeUntilDestroyed())
      .subscribe(() => this.load(this.resolved().from, this.resolved().to, this.projetId() || null));
    // The first run loads; a change of period or project reloads.
    effect(() => {
      const { from, to } = this.resolved();
      const projet = this.projetId();
      untracked(() => this.load(from, to, projet || null));
    });
  }

  protected recharger(): void {
    const { from, to } = this.resolved();
    this.failed.set(false);
    this.load(from, to, this.projetId() || null);
  }

  private load(from: string | null, to: string | null, projet: number | null): void {
    this.loading.set(true);
    this.service.dashboard(from, to, projet).subscribe({
      next: (d) => {
        this.data.set(d);
        this.failed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected nb(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : nombre.format(value);
  }

  protected signe(value: number | null | undefined, suffix = ''): string {
    if (value === null || value === undefined) return '—';
    return `${value > 0 ? '+' : value < 0 ? '−' : ''}${nombre.format(Math.abs(value))}${suffix}`;
  }

  protected exporter(): void {
    const { from, to } = this.resolved();
    this.exporting.set(true);
    this.service.exportDashboard(from, to, this.projetId() || null).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        downloadBlob(blob, `achats-${new Date().toISOString().slice(0, 10)}.csv`);
      },
      error: () => this.exporting.set(false),
    });
  }

  protected exporterCommandes(): void {
    const { from, to } = this.resolved();
    this.exporting.set(true);
    this.service.exportCommandes(from, to, this.projetId() || null).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        downloadBlob(blob, `achats-commandes-${new Date().toISOString().slice(0, 10)}.xlsx`);
      },
      error: () => this.exporting.set(false),
    });
  }

  protected hauteur(valeur: number): number {
    return (valeur / this.maxMois()) * 100;
  }
}
