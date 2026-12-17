import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CatalogueService } from './catalogue.service';
import { AchatArticle, AchatArticleOptions, ModeSuivi, NomARattacher } from '../../../core/models/achats/article.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';

/**
 * Catalogue d'articles de « Achats et matériel » (Administration, `materiel:catalogue`; the categories have their own page). An article is never deleted — it is
 * deactivated — and its code (OUT-/CON-) and tracking mode are fixed once created, which the form says instead of hiding.
 */
@Component({
  selector: 'app-achats-catalogue',
  imports: [LoadErrorComponent, FormsModule, DsCardComponent, PreviewDrawerComponent],
  templateUrl: './catalogue.component.html',
  styleUrl: './catalogue.component.scss',
})
export class CatalogueComponent implements OnInit {
  private readonly service = inject(CatalogueService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected readonly options = signal<AchatArticleOptions>({ categories: [], unites: [], modesSuivi: [] });
  protected readonly articles = signal<AchatArticle[]>([]);
  protected readonly total = signal(0);
  protected readonly lastPage = signal(1);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  protected readonly search = signal('');
  protected readonly filterCategorie = signal<number | ''>('');
  protected readonly filterMode = signal('');
  protected readonly filterActif = signal<'' | '0' | '1'>('');
  protected readonly page = signal(1);

  /** The article form: `null` = closed, `'new'` = creation, an id = edition. */
  protected readonly editing = signal<'new' | number | null>(null);
  protected readonly formNom = signal('');
  protected readonly formCategorie = signal<number | null>(null);
  protected readonly formUnite = signal('pièce');
  protected readonly formMode = signal<ModeSuivi>('unite');
  protected readonly formCode = signal('');
  protected readonly saving = signal(false);

  /** Free-typed names waiting for a link, and the panel that links them. */
  protected readonly aRattacher = signal(0);
  protected readonly linking = signal(false);
  protected readonly noms = signal<NomARattacher[]>([]);
  protected readonly nomsLoading = signal(false);
  protected readonly busyLink = signal<string | null>(null);
  private readonly activeArticles = signal<AchatArticle[]>([]);
  private readonly choices = signal<Record<string, number | null>>({});
  /** Set when the « Nouvel article » form was opened from a free-typed name: the new article is linked to it once created. */
  private pendingLink: string | null = null;
  /** The form was opened from the « Rattacher » panel: that panel comes back when the form is saved or cancelled. */
  private fromLinking = false;
  protected readonly formError = signal<string | null>(null);


  protected readonly canSave = computed(() => this.formNom().trim().length > 0 && this.formCategorie() !== null && !this.saving());
  protected readonly hasFilters = computed(() => !!(this.search() || this.filterCategorie() || this.filterMode() || this.filterActif()));

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.loadOptions();
    this.reload();
  }

  private loadOptions(): void {
    this.service.options().subscribe((options) => this.options.set(options));
  }

  protected reload(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service
      .articles({
        search: this.search().trim(),
        categorie_id: this.filterCategorie(),
        mode_suivi: this.filterMode(),
        actif: this.filterActif(),
        page: this.page(),
        per_page: 20,
      })
      .subscribe({
        next: (response) => {
          this.articles.set(response.data);
          this.total.set(response.meta.total);
          this.lastPage.set(response.meta.last_page);
          this.aRattacher.set(response.meta.aRattacher ?? 0);
          this.loading.set(false);
        },
        error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
      });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applyFilters(), 300);
  }

  protected applyFilters(): void {
    this.page.set(1);
    this.reload();
  }

  protected resetFilters(): void {
    this.search.set('');
    this.filterCategorie.set('');
    this.filterMode.set('');
    this.filterActif.set('');
    this.applyFilters();
  }

  protected goToPage(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.lastPage()));
    this.reload();
  }

  protected usedLabel(article: AchatArticle): string {
    const n = article.utiliseDans ?? 0;
    return `${n} demande${n > 1 ? 's' : ''}`;
  }

  protected modeLabel(mode: ModeSuivi): string {
    return mode === 'unite' ? "À l'unité" : 'En quantité';
  }

  // ---- article form ----

  protected openNew(): void {
    this.pendingLink = null;
    this.formNom.set('');
    this.formCategorie.set(this.options().categories[0]?.id ?? null);
    this.formUnite.set('pièce');
    this.formMode.set('unite');
    this.formCode.set('');
    this.formError.set(null);
    this.editing.set('new');
  }

  protected openEdit(article: AchatArticle): void {
    this.formNom.set(article.nom);
    this.formCategorie.set(article.categorieId);
    this.formUnite.set(article.unite);
    this.formMode.set(article.modeSuivi);
    this.formCode.set(article.code);
    this.formError.set(null);
    this.editing.set(article.id);
  }

  protected closeForm(): void {
    this.pendingLink = null;
    this.editing.set(null);
    this.formError.set(null);
    this.backToLinking();
  }

  private backToLinking(): void {
    if (!this.fromLinking) return;
    this.fromLinking = false;
    this.openLinking();
  }

  protected save(): void {
    const target = this.editing();
    const categorieId = this.formCategorie();
    if (target === null || categorieId === null || !this.canSave()) return;
    this.saving.set(true);
    this.formError.set(null);
    const body = { nom: this.formNom().trim(), categorieId, unite: this.formUnite() };
    const request$ =
      target === 'new'
        ? this.service.createArticle({ ...body, modeSuivi: this.formMode() })
        : this.service.updateArticle(target, body);
    request$.subscribe({
      next: (article) => {
        this.saving.set(false);
        this.editing.set(null);
        this.backToLinking();
        this.notifications.success(target === 'new' ? `Article « ${article.nom} » ajouté (${article.code}).` : 'Article modifié.');
        if (target === 'new' && this.pendingLink) {
          const libelle = this.pendingLink;
          this.pendingLink = null;
          this.link({ libelle } as NomARattacher, article.id);
        }
        this.reload();
      },
      error: (error: { details?: { errors?: Record<string, string[]> } }) => {
        this.saving.set(false);
        const errors = error?.details?.errors;
        this.formError.set((errors && Object.values(errors)[0]?.[0]) || "Impossible d'enregistrer cet article.");
      },
    });
  }

  protected toggleActif(article: AchatArticle): void {
    const next = !article.actif;
    const proceed = () =>
      this.service.updateArticle(article.id, { actif: next }).subscribe({
        next: () => {
          this.notifications.success(next ? `« ${article.nom} » est réactivé.` : `« ${article.nom} » est désactivé.`);
          this.reload();
        },
      });
    if (next) {
      proceed();
      return;
    }
    this.confirmDialog
      .confirm({
        title: "Désactiver l'article",
        message: `« ${article.nom} » ne sera plus proposé dans les nouvelles demandes. Les demandes et pièces existantes le gardent.`,
        danger: true,
      })
      .subscribe((confirmed) => confirmed && proceed());
  }

  // ---- free-typed names ----

  protected openLinking(): void {
    this.linking.set(true);
    this.loadNoms();
  }

  protected closeLinking(): void {
    this.linking.set(false);
  }

  private loadNoms(): void {
    this.nomsLoading.set(true);
    this.service.aRattacher().subscribe({
      next: (noms) => {
        this.noms.set(noms);
        this.nomsLoading.set(false);
      },
      error: () => this.nomsLoading.set(false),
    });
    this.service.articles({ actif: '1', per_page: 100 }).subscribe((r) => this.activeArticles.set(r.data));
  }

  protected candidates(nom: NomARattacher): AchatArticle[] {
    return this.activeArticles().filter((a) => a.modeSuivi === nom.modeSuivi);
  }

  protected choiceFor(nom: NomARattacher): number | null {
    return this.choices()[nom.libelle] ?? null;
  }

  protected choose(nom: NomARattacher, articleId: number | null): void {
    this.choices.update((c) => ({ ...c, [nom.libelle]: articleId }));
  }

  protected link(nom: NomARattacher, articleId: number | null = this.choiceFor(nom)): void {
    if (articleId === null) return;
    this.busyLink.set(nom.libelle);
    this.service.rattacher(nom.libelle, articleId).subscribe({
      next: (result) => {
        this.busyLink.set(null);
        this.notifications.success(
          result.rattachees > 0
            ? `« ${nom.libelle} » rattaché au catalogue (${result.rattachees} ligne${result.rattachees > 1 ? 's' : ''}).`
            : 'Aucune ligne rattachée : le mode de suivi de cet article ne correspond pas.',
        );
        this.reload();
        if (this.linking()) this.loadNoms();
      },
      error: () => this.busyLink.set(null),
    });
  }

  /** « Créer l'article » for a free-typed name: the form opens filled with it, and the new article is linked on save. */
  protected createFrom(nom: NomARattacher): void {
    this.linking.set(false);
    this.openNew();
    this.fromLinking = true;
    this.formNom.set(nom.libelle);
    this.formMode.set(nom.modeSuivi);
    if (this.options().unites.includes(nom.unite)) this.formUnite.set(nom.unite);
    this.pendingLink = nom.libelle;
  }
}
