import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { DsSearchableSelectComponent, SearchableSelectOption, SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { MaterielService } from '../materiel.service';
import { relativeDate } from '../materiel.util';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { ArticleStock, DetailArticle, InventaireFilters, MaterielParArticle, PieceArticle, RepartitionProjet } from '../../../../core/models/achats/materiel.model';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { FcfaPipe } from '../../../../shared/pipes/fcfa.pipe';
import { montantCourt } from '../par-projet/par-projet.util';
import { PiecesDrawerComponent } from '../pieces-drawer/pieces-drawer.component';

/** The articles looked at lately, newest first: a comfort of this browser only. */
const RECENTS_KEY = 'achats.par-article.recents';
const RECENTS_MAX = 5;

/**
 * « Matériel par article » — how many of an article we already have, where and in what state, to look at before buying more.
 * Read-only: one article at a time, chosen in a searchable picker. The server sends the whole chosen article; the filters of the
 * list of pieces are applied here.
 */
@Component({
  selector: 'app-par-article',
  imports: [LoadErrorComponent, ApercuLinkDirective, FormsModule, DsSearchableSelectComponent, EmptyStateComponent, FcfaPipe, PiecesDrawerComponent],
  templateUrl: './par-article.component.html',
  styleUrl: './par-article.component.scss',
})
export class ParArticleComponent implements OnInit {
  private readonly service = inject(MaterielService);
  private readonly router = inject(Router);

  protected readonly data = signal<MaterielParArticle | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly switching = signal(false);
  protected readonly exporting = signal(false);

  private readonly recents = signal<number[]>(lireRecents());

  protected readonly categorie = signal('');
  protected readonly projetFiltre = signal('');
  protected readonly etatFiltre = signal<'' | 'bon' | 'moyen' | 'mauvais'>('');

  protected readonly montantCourt = montantCourt;
  protected readonly detail = computed(() => this.data()?.detail ?? null);

  protected readonly categories = computed(() => [...new Set((this.data()?.articles ?? []).map((a) => a.categorie).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, 'fr')));

  private readonly articles = computed(() => (this.data()?.articles ?? []).filter((a) => !this.categorie() || a.categorie === this.categorie()));
  protected readonly options = computed(() => this.articles().map((a) => this.option(a)));
  /** Still shown in the closed picker when the category filter leaves it out. */
  protected readonly choisi = computed(() => {
    const id = this.detail()?.id;
    const article = this.data()?.articles.find((a) => a.id === id);
    return article ? this.option(article) : null;
  });
  /** The picker caches its sections: this tells it when they changed. */
  protected readonly cle = computed(() => `${this.categorie()}|${this.recents().join(',')}|${this.articles().length}`);

  /** Open and nothing typed: what to watch, then what was looked at, then the rest; nothing is listed twice. */
  protected readonly suggestions = () => {
    const { surveiller, recents } = this.sections();
    const vide: SearchableSelectSuggestions = { recents: recents.map((a) => this.option(a)), frequents: [], contextual: { label: 'À surveiller', options: surveiller.map((a) => this.option(a)) } };
    return of(vide);
  };

  protected readonly page = (offset: number, limit: number) => {
    const { surveiller, recents } = this.sections();
    const deja = new Set([...surveiller, ...recents].map((a) => a.id));
    return of(this.articles().filter((a) => !deja.has(a.id)).slice(offset, offset + limit).map((a) => this.option(a)));
  };

  private sections(): { surveiller: ArticleStock[]; recents: ArticleStock[] } {
    const articles = this.articles();
    const surveiller = articles.filter((a) => a.mauvais > 0).sort((a, b) => b.mauvais - a.mauvais);
    const recents = this.recents()
      .map((id) => articles.find((a) => a.id === id))
      .filter((a): a is ArticleStock => !!a && a.mauvais === 0);
    return { surveiller, recents };
  }

  private option(a: ArticleStock): SearchableSelectOption {
    return { id: a.id, label: a.nom, hint: a.mauvais > 0 ? `${this.quantiteLabel(a)} · ${a.mauvais} mauvais` : this.quantiteLabel(a), keywords: a.code };
  }

  private retenir(id: number): void {
    this.recents.update((r) => [id, ...r.filter((x) => x !== id)].slice(0, RECENTS_MAX));
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(this.recents()));
    } catch {
      /* private mode: recents just are not kept */
    }
  }

  /** Projects of the chosen article, for the filter of its pieces. */
  protected readonly projets = computed(() => [...new Set((this.detail()?.pieces ?? []).map((p) => p.projet?.nom).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'fr')));

  protected readonly pieces = computed<PieceArticle[]>(() =>
    (this.detail()?.pieces ?? []).filter((p) => (!this.projetFiltre() || p.projet?.nom === this.projetFiltre()) && (!this.etatFiltre() || p.etat === this.etatFiltre())),
  );

  constructor() {
    inject(ApercuService)
      .changed$.pipe(takeUntilDestroyed())
      .subscribe(() => this.load(this.detail()?.id ?? null));
  }

  /** The pieces of one project, listed in a side panel from « Répartition par projet » (null = closed). */
  protected readonly piecesDe = signal<{ titre: string; filtres: InventaireFilters; lien: Record<string, string | number> } | null>(null);

  protected voirPieces(a: DetailArticle, r: RepartitionProjet): void {
    if (!r.projetId) return;
    this.piecesDe.set({
      titre: `${a.nom} · ${r.projet ?? 'Sans projet'}`,
      filtres: { statut: 'en_service', projet_id: r.projetId, article_id: a.id },
      lien: { projet_id: r.projetId, article_id: a.id },
    });
  }

  ngOnInit(): void {
    // The article looked at last; the server falls back to the first one when it is gone.
    this.load(this.recents()[0] ?? null);
  }

  protected load(articleId: number | null): void {
    this.switching.set(true);
    this.loadFailed.set(false);
    this.service.parArticle(articleId).subscribe({
      next: (d) => {
        this.data.set(d);
        if (d.detail) this.retenir(d.detail.id);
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

  protected choose(id: number): void {
    if (id === this.detail()?.id) return;
    this.projetFiltre.set('');
    this.etatFiltre.set('');
    this.load(id);
  }

  /** « 9 » for a per-unit article, « 11 bob. » for a consumable. */
  protected quantiteLabel(a: ArticleStock): string {
    if (a.modeSuivi === 'unite') return String(a.quantite);
    return `${new Intl.NumberFormat('fr-FR').format(a.quantite)} ${a.unite.length > 4 ? a.unite.slice(0, 3) + '.' : a.unite}`;
  }

  protected part(r: RepartitionProjet, key: 'bon' | 'moyen' | 'mauvais' | 'enStock'): number {
    return r.total > 0 ? (r[key] / r.total) * 100 : 0;
  }

  /** Bars are drawn on one scale: the project that holds the most fills the track. */
  protected scale(r: RepartitionProjet): number {
    const max = Math.max(...(this.detail()?.repartition.map((x) => x.total) ?? [1]), 1);
    return (r.total / max) * 100;
  }

  protected totalRepartition(): number {
    return (this.detail()?.repartition ?? []).reduce((sum, r) => sum + r.total, 0);
  }

  protected dernier(p: PieceArticle): string {
    return p.dernierMouvement ? `${p.dernierMouvement.typeLabel} · ${relativeDate(p.dernierMouvement.at)}` : '—';
  }

  protected etatLabel(etat: string): string {
    return etat === 'bon' ? 'Bon' : etat === 'moyen' ? 'Moyen' : 'Mauvais';
  }

  protected date(iso: string | null): string {
    return iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  }

  protected demander(): void {
    const id = this.detail()?.id;
    if (id) void this.router.navigate(['/achats/demandes/nouvelle'], { queryParams: { article: id } });
  }

  protected exportXlsx(): void {
    const id = this.detail()?.id;
    if (!id) return;
    this.exporting.set(true);
    this.service.exportXlsx({ article_id: id }).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        downloadBlob(blob, `materiel-${this.detail()?.code ?? 'article'}-${new Date().toISOString().slice(0, 10)}.xlsx`);
      },
      error: () => this.exporting.set(false),
    });
  }
}

function lireRecents(): number[] {
  try {
    const lu: unknown = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]');
    return Array.isArray(lu) ? lu.filter((x): x is number => typeof x === 'number').slice(0, RECENTS_MAX) : [];
  } catch {
    return [];
  }
}
