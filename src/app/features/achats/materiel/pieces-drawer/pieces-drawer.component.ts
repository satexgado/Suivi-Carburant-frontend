import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventaireFilters, Materiel } from '../../../../core/models/achats/materiel.model';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { MaterielService } from '../materiel.service';
import { etatVariant } from '../materiel.util';

const LIMITE = 100;

/**
 * « The pieces behind this line »: a side panel opened by a click on a row of a summary screen (a cell of Projets × catégories,
 * a project of Matériel par article…). It lists the pieces the row counts (code, state, holder) from the inventory, with the same
 * filters; a code opens the piece. Read-only: nothing here changes a piece. The caller passes `filtres` (null = closed).
 */
@Component({
  selector: 'app-pieces-drawer',
  standalone: true,
  imports: [RouterLink, DsBadgeComponent, EmptyStateComponent, PreviewDrawerComponent, ApercuLinkDirective],
  templateUrl: './pieces-drawer.component.html',
  styleUrl: './pieces-drawer.component.scss',
})
export class PiecesDrawerComponent {
  private readonly service = inject(MaterielService);

  readonly filtres = input<InventaireFilters | null>(null);
  readonly titre = input('');
  /** Where « Ouvrir dans l'inventaire » leads (the same filters, plus a label the inventory shows). */
  readonly lienParams = input<Record<string, string | number>>({});
  readonly closed = output<void>();

  protected readonly pieces = signal<Materiel[]>([]);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly tronque = computed(() => this.total() > this.pieces().length);
  protected readonly etatVariant = etatVariant;

  private requete = 0;

  constructor() {
    effect(() => {
      const f = this.filtres();
      untracked(() => (f ? this.charger(f) : this.vider()));
    });
  }

  protected charger(f: InventaireFilters): void {
    const id = ++this.requete;
    this.loading.set(true);
    this.failed.set(false);
    this.service.inventaire({ ...f, per_page: LIMITE }).subscribe({
      next: (r) => {
        if (id !== this.requete) return;
        this.pieces.set(r.data);
        this.total.set(r.meta.total);
        this.loading.set(false);
      },
      error: () => {
        if (id !== this.requete) return;
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  private vider(): void {
    this.requete++;
    this.pieces.set([]);
    this.total.set(0);
    this.loading.set(false);
    this.failed.set(false);
  }
}
