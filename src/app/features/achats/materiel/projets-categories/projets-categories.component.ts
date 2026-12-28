import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MaterielService } from '../materiel.service';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { ArticleCellule, Cellule, InventaireFilters, LigneProjetCategorie, ProjetsCategories } from '../../../../core/models/achats/materiel.model';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { montantCourt } from '../par-projet/par-projet.util';
import { PiecesDrawerComponent } from '../pieces-drawer/pieces-drawer.component';

type Mesure = 'pieces' | 'valeur' | 'mauvais';

/**
 * « Projets × catégories » — a heat map of the equipment followed one by one: a project per row, a category per column, the
 * darker the cell the more of it. A click on a cell lists the articles behind it. Read-only; the server sends every cell with its
 * articles, so switching the measure or the cell never calls it again (only the region does).
 */
@Component({
  selector: 'app-projets-categories',
  imports: [LoadErrorComponent, FormsModule, RouterLink, EmptyStateComponent, PiecesDrawerComponent],
  templateUrl: './projets-categories.component.html',
  styleUrl: './projets-categories.component.scss',
})
export class ProjetsCategoriesComponent implements OnInit {
  private readonly service = inject(MaterielService);

  protected readonly data = signal<ProjetsCategories | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly exporting = signal(false);
  protected readonly region = signal<number | ''>('');
  protected readonly mesure = signal<Mesure>('pieces');
  protected readonly choix = signal<{ projetId: number; categorie: string } | null>(null);

  protected readonly montantCourt = montantCourt;

  /** The biggest cell of the chosen measure: it fixes the darkest shade and the legend. */
  protected readonly maximum = computed(() => {
    const d = this.data();
    if (!d) return 0;
    return Math.max(0, ...d.projets.flatMap((p) => Object.values(p.cells).map((c) => this.valeurDe(c))));
  });

  protected readonly selection = computed(() => {
    const d = this.data();
    const c = this.choix();
    if (!d || !c) return null;
    const projet = d.projets.find((p) => p.id === c.projetId);
    const cellule = projet?.cells[c.categorie];
    const categorie = d.categories.find((x) => x.nom === c.categorie);
    return projet && cellule && categorie ? { projet, cellule, categorie } : null;
  });

  /** The pieces behind a line of the chosen cell, listed in a side panel (null = closed). */
  protected readonly piecesDe = signal<{ titre: string; filtres: InventaireFilters; lien: Record<string, string | number> } | null>(null);

  protected voirPieces(a: ArticleCellule): void {
    const s = this.selection();
    if (!s) return;
    const region = this.region() ? { region_id: Number(this.region()) } : {};
    // A piece typed freely has no catalogue article: it is found by its name.
    const cible = a.id ? { article_id: a.id } : { search: a.nom };
    this.piecesDe.set({
      titre: `${a.nom} · ${s.projet.nom}`,
      filtres: { statut: 'en_service', projet_id: s.projet.id, ...cible, ...region },
      lien: { projet_id: s.projet.id, ...(a.id ? { article_id: a.id } : { search: a.nom }) },
    });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service.projetsCategories(this.region() || null).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
        if (!d.prixVisibles && this.mesure() === 'valeur') this.mesure.set('pieces');
        this.choix.set(this.parDefaut(d));
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  /** Opens on the cell that most deserves a look: the one with the most pieces in a bad state, else the biggest one. */
  private parDefaut(d: ProjetsCategories): { projetId: number; categorie: string } | null {
    let best: { projetId: number; categorie: string; score: number } | null = null;
    for (const p of d.projets) {
      for (const [categorie, c] of Object.entries(p.cells)) {
        const score = c.mauvais * 1000 + c.pieces;
        if (!best || score > best.score) best = { projetId: p.id, categorie, score };
      }
    }
    return best ? { projetId: best.projetId, categorie: best.categorie } : null;
  }

  protected setRegion(value: number | ''): void {
    this.region.set(value);
    this.load();
  }

  protected valeurDe(c: Cellule | undefined): number {
    if (!c) return 0;
    return this.mesure() === 'pieces' ? c.pieces : this.mesure() === 'mauvais' ? c.mauvais : (c.valeur ?? 0);
  }

  protected texte(c: Cellule | undefined): string {
    const v = this.valeurDe(c);
    if (!v) return '—';
    return this.mesure() === 'valeur' ? montantCourt(v) : String(v);
  }

  /** Shade of a cell, 0–100: a share of the accent colour. */
  protected teinte(c: Cellule | undefined): number {
    const max = this.maximum();
    return max > 0 ? Math.round((this.valeurDe(c) / max) * 100) : 0;
  }

  protected maxTexte(): string {
    return this.mesure() === 'valeur' ? montantCourt(this.maximum()) : String(this.maximum());
  }

  protected choisir(p: LigneProjetCategorie, categorie: string): void {
    if (p.cells[categorie]) this.choix.set({ projetId: p.id, categorie });
  }

  protected estChoisie(p: LigneProjetCategorie, categorie: string): boolean {
    const c = this.choix();
    return !!c && c.projetId === p.id && c.categorie === categorie;
  }

  protected plural(n: number, one: string, many: string): string {
    return `${n} ${n > 1 ? many : one}`;
  }

  protected exportXlsx(): void {
    this.exporting.set(true);
    this.service.exportXlsx({ region_id: this.region(), statut: 'en_service' }).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        downloadBlob(blob, `materiel-${new Date().toISOString().slice(0, 10)}.xlsx`);
      },
      error: () => this.exporting.set(false),
    });
  }
}
