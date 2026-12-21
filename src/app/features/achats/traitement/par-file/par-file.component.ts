import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DemandesService } from '../../demandes/demandes.service';
import { DemandeMateriel, FileTraitement, TraitementCompteurs } from '../../../../core/models/achats/demande-materiel.model';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { narrowScreen } from '../narrow-screen';
import { daysLabel, waitDays } from '../traitement.util';
import { TraiterPanelComponent } from './traiter-panel.component';
import { ScrollHintDirective } from '../../../../shared/directives/scroll-hint.directive';
import type { Queue } from '../traitement.component';

/**
 * « Traitement » › Par file: one queue at a time (oldest first), the request being treated on the right with the form of its
 * step. « … et suivante » moves on; « Passer » puts the request at the end. A session counter (« 2 / 5 traitées »), ↑/↓ and
 * Ctrl+Entrée keep the hands on the keyboard.
 */
@Component({
  selector: 'app-par-file',
  imports: [LoadErrorComponent, EmptyStateComponent, TraiterPanelComponent, ScrollHintDirective],
  templateUrl: './par-file.component.html',
  styleUrl: './par-file.component.scss',
})
export class ParFileComponent {
  private readonly service = inject(DemandesService);

  readonly queues = input.required<Queue[]>();
  readonly counts = input.required<TraitementCompteurs>();
  /** Open on this queue and this request (the main button of « Par demande »). */
  readonly focus = input<{ queue: FileTraitement; id: number } | null>(null);
  readonly changed = output<void>();
  /** Narrow screens: the form of a request is open full screen (the parent hides its toolbar meanwhile). */
  readonly detailOpen = output<boolean>();

  private readonly panel = viewChild(TraiterPanelComponent);

  protected readonly current = signal<Queue | null>(null);
  protected readonly rows = signal<DemandeMateriel[]>([]);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly narrow = narrowScreen();
  protected readonly mobileDetail = signal(false);
  protected readonly processed = signal(0);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  private loadSeq = 0;

  protected readonly selected = computed(() => this.rows().find((r) => r.id === this.selectedId()) ?? null);
  protected readonly index = computed(() => this.rows().findIndex((r) => r.id === this.selectedId()));
  protected readonly sessionTotal = computed(() => this.processed() + this.rows().length);
  protected readonly progress = computed(() => (this.sessionTotal() ? (this.processed() / this.sessionTotal()) * 100 : 0));
  protected readonly shortcut = computed(() => ({ estimer: 'Envoyer à la direction et suivante', besoin: 'Valider et suivante', prix: 'Valider et suivante', commande: 'Commander et suivante', livraison: 'Enregistrer et suivante' })[this.kindHint()]);
  private readonly kindHint = computed<'estimer' | 'besoin' | 'prix' | 'commande' | 'livraison'>(() => {
    switch (this.current()?.key) {
      case 'a_valider':
        return this.selected()?.can.decideBesoin ? 'besoin' : 'prix';
      case 'a_approvisionner':
        return 'commande';
      case 'a_livrer':
        return 'livraison';
      default:
        return 'estimer';
    }
  });

  constructor() {
    // First queue (or the one asked for), then again when the caller's queues change.
    effect(() => {
      const queues = this.queues();
      const focus = this.focus();
      untracked(() => {
        const wanted = (focus && queues.find((q) => q.key === focus.queue)) ?? queues.find((q) => (this.counts().files[q.key] ?? 0) > 0) ?? queues[0] ?? null;
        this.current.set(wanted);
        this.processed.set(0);
        if (wanted) this.load(focus && focus.queue === wanted.key ? focus.id : undefined, undefined, !!focus);
      });
    });
    effect(() => {
      const open = this.mobileDetail();
      untracked(() => this.detailOpen.emit(open));
    });
  }

  protected selectQueue(queue: Queue): void {
    if (this.current()?.key === queue.key) return;
    this.current.set(queue);
    this.processed.set(0);
    this.mobileDetail.set(false);
    this.load();
  }

  protected refresh(): void {
    this.load(this.selectedId() ?? undefined);
  }

  /** Reads the queue; keeps `preferId` selected when it is still there. `acted` is the request just treated (counted when it left). */
  protected load(preferId?: number, acted?: number, openDetail = false): void {
    const queue = this.current();
    if (!queue) return;
    const seq = ++this.loadSeq;
    this.loading.set(this.rows().length === 0);
    this.failed.set(false);
    this.service.list({ file: queue.key, per_page: 50 }).subscribe({
      next: (r) => {
        if (seq !== this.loadSeq) return;
        this.rows.set(r.data);
        this.loading.set(false);
        if (acted !== undefined && !r.data.some((d) => d.id === acted)) this.processed.update((n) => n + 1);
        // Wide: a request is always selected. Narrow: the list comes first, unless one was asked for or is being chained.
        const wanted = r.data.find((d) => d.id === preferId) ?? (this.narrow() ? undefined : r.data[0]);
        this.selectedId.set(wanted?.id ?? null);
        if (!wanted) this.mobileDetail.set(false);
        else if (openDetail && this.narrow()) this.mobileDetail.set(true);
        this.changed.emit();
      },
      error: () => {
        if (seq !== this.loadSeq) return;
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected select(id: number): void {
    this.selectedId.set(id);
    if (this.narrow()) this.mobileDetail.set(true);
  }

  protected closeDetail(): void {
    this.mobileDetail.set(false);
  }

  /** The step was done: read the queue again and move on to the request that followed. */
  protected onDone(done: DemandeMateriel): void {
    const rows = this.rows();
    const at = rows.findIndex((r) => r.id === done.id);
    const following = rows[at + 1]?.id ?? rows.find((r) => r.id !== done.id)?.id;
    this.load(following, done.id);
  }

  protected onChanged(updated: DemandeMateriel): void {
    this.rows.update((all) => all.map((r) => (r.id === updated.id ? updated : r)));
  }

  protected skip(): void {
    const rows = this.rows();
    const at = this.index();
    if (rows.length < 2 || at < 0) return;
    const reordered = [...rows.slice(0, at), ...rows.slice(at + 1), rows[at]];
    this.rows.set(reordered);
    this.selectedId.set(rows[(at + 1) % rows.length].id);
  }

  protected step(offset: number): void {
    const next = this.rows()[this.index() + offset];
    if (next) this.selectedId.set(next.id);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.panel()?.submit();
    } else if (!typing && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      this.step(event.key === 'ArrowDown' ? 1 : -1);
    }
  }

  // ---- row helpers ----

  /** Days at the current step (since the last history entry). */
  protected waited = (d: DemandeMateriel): number => waitDays(d);
  protected daysLabel = daysLabel;

  /** The line under the number: what matters to the step of the queue. */
  protected info(d: DemandeMateriel): string {
    switch (this.current()?.key) {
      case 'a_valider':
        return d.etape === 'besoin_a_valider' ? `Besoin · ${d.nbLignes} art.` : d.totalEstime ? `Prix · ${new Intl.NumberFormat('fr-FR').format(d.totalEstime)} FCFA` : 'Prix';
      case 'a_approvisionner':
        return d.totalEstime ? `${new Intl.NumberFormat('fr-FR').format(d.totalEstime)} FCFA validés` : 'Validée';
      case 'a_livrer':
        return `${d.livraison.livrees} / ${d.livraison.total} livrés`;
      default:
        return `${d.nbLignes} article${d.nbLignes > 1 ? 's' : ''}`;
    }
  }
}
