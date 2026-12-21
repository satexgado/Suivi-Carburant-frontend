import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MaterielService } from '../materiel.service';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { MaterielParProjet, ProjetMaterielResume } from '../../../../core/models/achats/materiel.model';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { Filtres, Mode, SANS_SITE, filtrerPieces, filtrerStocks, grouperParDetenteur, grouperParSite, montantCourt, siteKey } from './par-projet.util';

/**
 * « Matériel par projet » — what each project has in the field, site by site and holder by holder. Read-only: the list of projects on
 * the left, the chosen project on the right (key figures, filters, then the blocks). The server sends the whole chosen project; the
 * filters and the grouping are done here, so typing in the search never calls the server.
 */
import { FcfaPipe } from '../../../../shared';

@Component({
  selector: 'app-par-projet',
  imports: [FcfaPipe, LoadErrorComponent, ApercuLinkDirective, FormsModule, EmptyStateComponent],
  templateUrl: './par-projet.component.html',
  styleUrl: './par-projet.component.scss',
})
export class ParProjetComponent implements OnInit {
  private readonly service = inject(MaterielService);

  protected readonly data = signal<MaterielParProjet | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly switching = signal(false);
  protected readonly exporting = signal(false);

  protected readonly search = signal('');
  protected readonly site = signal('');
  protected readonly etat = signal<Filtres['etat']>('');
  protected readonly mode = signal<Mode>('site');

  protected readonly SANS_SITE = SANS_SITE;
  protected readonly montantCourt = montantCourt;

  protected readonly projet = computed(() => this.data()?.detail?.projet ?? null);

  /** The sites of the chosen project, for the filter. */
  protected readonly sites = computed(() => {
    const seen = new Map<string, string>();
    for (const p of this.data()?.detail?.pieces ?? []) seen.set(siteKey(p), p.site?.nom ?? 'Site non précisé');
    return [...seen.entries()].map(([key, nom]) => ({ key, nom })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  });

  private readonly filtres = computed<Filtres>(() => ({ search: this.search(), site: this.site(), etat: this.etat() }));

  protected readonly groupes = computed(() => {
    const detail = this.data()?.detail;
    if (!detail) return [];
    const pieces = filtrerPieces(detail.pieces, this.filtres());
    const stocks = filtrerStocks(detail.stocks, this.filtres());
    return this.mode() === 'site' ? grouperParSite(pieces, stocks) : grouperParDetenteur(pieces, stocks);
  });

  constructor() {
    inject(ApercuService)
      .changed$.pipe(takeUntilDestroyed())
      .subscribe(() => this.load(this.data()?.detail?.projet.id ?? null));
  }

  ngOnInit(): void {
    this.load(null);
  }

  protected load(projetId: number | null): void {
    this.switching.set(true);
    this.loadFailed.set(false);
    this.service.parProjet(projetId).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
        this.switching.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
        this.switching.set(false);
      },
    });
  }

  protected choose(p: ProjetMaterielResume): void {
    if (p.id === this.projet()?.id) return;
    this.site.set('');
    this.etat.set('');
    this.search.set('');
    this.load(p.id);
  }

  /** Width of each part of the state bar, in percent of the project's pieces. */
  protected part(p: ProjetMaterielResume, key: 'bon' | 'moyen' | 'mauvais'): number {
    return p.pieces > 0 ? (p.etats[key] / p.pieces) * 100 : 0;
  }

  protected exportXlsx(): void {
    const id = this.projet()?.id;
    if (!id) return;
    this.exporting.set(true);
    this.service.exportXlsx({ projet_id: id }).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        downloadBlob(blob, `materiel-${this.projet()?.nom ?? 'projet'}-${new Date().toISOString().slice(0, 10)}.xlsx`);
      },
      error: () => this.exporting.set(false),
    });
  }

  protected plural(n: number, one: string, many: string): string {
    return `${n} ${n > 1 ? many : one}`;
  }
}
