import { UnsavedChangesService } from '../../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../../core/unsaved/unsaved-guard.directive';
import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DemandesService } from '../demandes.service';
import { DemandeOptions, URGENCE_LABELS, Urgence } from '../../../../core/models/achats/demande-materiel.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { ImageLightboxComponent } from '../../../../shared/ui/image-lightbox/image-lightbox.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';

const RECENTS_KEY = 'achats.demande.recentArticles';

/** One line of the form: a catalogue article (`articleId`) or a free-typed one (« Nouvel article — l'achat le rattachera au catalogue »). */
interface LigneForm {
  key: number;
  articleId: number | null;
  libelle: string;
  quantite: string;
  unite: string;
  photo: File | null;
}

/** « Nouvelle demande de matériel ». The requester enters NO price: the buyer estimates, the DG decides. */
@Component({
  selector: 'app-achats-nouvelle-demande',
  imports: [UnsavedGuardDirective, LoadErrorComponent, FormsModule, RouterLink, DsCardComponent, ImageLightboxComponent],
  templateUrl: './nouvelle-demande.component.html',
  styleUrl: './nouvelle-demande.component.scss',
})
export class NouvelleDemandeComponent implements OnInit, OnDestroy {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly service = inject(DemandesService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(NotificationService);

  protected readonly options = signal<DemandeOptions | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly urgenceLabels = URGENCE_LABELS;
  protected readonly today = new Date().toISOString().slice(0, 10);

  // Declared BEFORE `lignes`: its initialiser calls blankLigne(), which reads this counter.
  private nextKey = 1;

  protected readonly projetId = signal<number | null>(null);
  protected readonly siteId = signal<number | null>(null);
  protected readonly dateSouhaitee = signal('');
  protected readonly urgence = signal<Urgence>('normale');
  protected readonly justification = signal('');
  protected readonly lignes = signal<LigneForm[]>([]);
  protected readonly dragging = signal(false);
  /** Photo preview: the line whose photo is shown (null = closed) and its object URL (revoked on close/replace/destroy). */
  protected readonly previewTarget = signal<{ kind: 'ligne'; key: number } | { kind: 'piece'; index: number } | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly previewName = computed(() => {
    const t = this.previewTarget();
    if (!t) return '';
    return (t.kind === 'ligne' ? this.lignes().find((l) => l.key === t.key)?.photo?.name : this.piecesJointes()[t.index]?.name) ?? '';
  });
  private readonly replaceInput = viewChild<ElementRef<HTMLInputElement>>('replaceInput');
  /** The search box that adds an article: its text, whether its list is open, the articles last used on this device. */
  protected readonly query = signal('');
  protected readonly searchOpen = signal(false);
  private readonly recentIds = signal<number[]>(this.loadRecents());
  protected readonly piecesJointes = signal<File[]>([]);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly valid = computed(
    () =>
      this.projetId() !== null &&
      this.siteId() !== null &&
      this.justification().trim().length >= 3 &&
      this.lignes().length > 0 &&
      this.lignes().every((l) => (l.articleId !== null || l.libelle.trim().length > 0) && parseFloat(l.quantite) > 0),
  );
  /** What still prevents sending, in words (shown under the summary while the button is disabled). */
  protected readonly missing = computed(() => {
    const out: string[] = [];
    if (this.projetId() === null) out.push('le projet');
    if (this.siteId() === null) out.push('le site de livraison');
    if (this.justification().trim().length < 3) out.push('la justification');
    if (this.lignes().length === 0) out.push('au moins un article');
    else if (!this.lignes().every((l) => l.articleId !== null || l.libelle.trim().length > 0)) out.push('le nom des articles');
    else if (!this.lignes().every((l) => parseFloat(l.quantite) > 0)) out.push('les quantités');
    return out;
  });

  /** Catalogue articles matching the search text (code, name or category). */
  protected readonly suggestions = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return [];
    return (this.options()?.articles ?? [])
      .filter((a) => `${a.code} ${a.nom} ${a.categorie ?? ''}`.toLowerCase().includes(q))
      .slice(0, 6);
  });

  /** « Nouvel article » is offered unless the typed text is exactly a catalogue name. */
  protected readonly canCreateFree = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q.length > 0 && !(this.options()?.articles ?? []).some((a) => a.nom.toLowerCase() === q);
  });

  /** Quick adds under the search box: the articles used last on this device, topped up with the first of the catalogue so the row is
   * never empty (« Récents » when it comes from the history, « Catalogue » otherwise). Never an article already on the request. */
  protected readonly recentArticles = computed(() => {
    const articles = this.options()?.articles ?? [];
    const used = new Set(this.lignes().map((l) => l.articleId));
    const fromHistory = this.recentIds()
      .map((id) => articles.find((a) => a.id === id))
      .filter((a): a is (typeof articles)[number] => !!a && !used.has(a.id));
    const filler = articles.filter((a) => !used.has(a.id) && !fromHistory.includes(a));
    return [...fromHistory, ...filler].slice(0, 4);
  });

  protected readonly recentsLabel = computed(() => (this.recentIds().length > 0 ? 'Récents :' : 'Catalogue :'));

  /** What each non-default urgency means, so the choice is not made blind (guidance only: it promises nothing about routing). */
  protected readonly urgenceHint = computed(() => {
    const u = this.urgence();
    if (u === 'urgente') return 'À choisir si le besoin ne peut pas attendre le délai habituel.';
    if (u === 'bloquant') return 'À choisir seulement si le travail est à l’arrêt sans ce matériel.';
    return '';
  });

  /** Free-typed articles: the tracking mode is set afterwards by an administrator, never by the requester. */
  protected readonly nbNouveaux = computed(() => this.lignes().filter((l) => l.articleId === null).length);

  ngOnInit(): void {
    // « Demander un remplacement » from the file of a piece: the request opens already describing it.
    const query = this.route.snapshot.queryParamMap;
    const remplace = query.get('remplace');
    if (remplace) {
      this.justification.set(`Remplacement de ${remplace} (mauvais état)`);
      this.lignes.set([{ ...this.blankLigne(), libelle: query.get('libelle') ?? '' }]);
    }
    this.chargerOptions();
  }

  protected chargerOptions(): void {
    const query = this.route.snapshot.queryParamMap;
    const remplace = query.get('remplace');
    this.loadFailed.set(false);
    this.service.options().subscribe({ error: () => this.loadFailed.set(true), next: (options) => {
      this.options.set(options);
      // « Demander cet article » from « Matériel par article »: the request opens with that catalogue article on its first line.
      const demande = options.articles.find((a) => a.id === Number(query.get('article')));
      if (demande && !remplace) this.addArticle(demande);
      const projet = Number(query.get('projet'));
      if (remplace && projet && options.projets.some((p) => p.id === projet)) this.projetId.set(projet);
      else if (options.projets.length === 1) this.projetId.set(options.projets[0].id);
    } });
  }

  private blankLigne(): LigneForm {
    return { key: this.nextKey++, articleId: null, libelle: '', quantite: '1', unite: 'pièce', photo: null };
  }

  protected articleOf(ligne: LigneForm) {
    return ligne.articleId === null ? null : (this.options()?.articles.find((a) => a.id === ligne.articleId) ?? null);
  }

  /** Adds a catalogue article (its name, unit and tracking mode come from the catalogue). */
  protected addArticle(article: DemandeOptions['articles'][number]): void {
    this.lignes.update((all) => [
      ...all,
      { ...this.blankLigne(), articleId: article.id, libelle: article.nom, unite: article.unite },
    ]);
    this.rememberRecent(article.id);
    this.query.set('');
    this.searchOpen.set(false);
  }

  /** Adds an article that is not in the catalogue: the buyer will attach it to the catalogue. */
  protected addFree(name: string): void {
    const libelle = name.trim();
    if (!libelle) return;
    this.lignes.update((all) => [...all, { ...this.blankLigne(), libelle }]);
    this.query.set('');
    this.searchOpen.set(false);
  }

  /** Enter in the search box: the catalogue article whose name is exactly the text, else a new article. */
  protected onSearchEnter(event: Event): void {
    event.preventDefault();
    const q = this.query().trim().toLowerCase();
    if (!q) return;
    const exact = this.suggestions().find((a) => a.nom.toLowerCase() === q);
    if (exact) this.addArticle(exact);
    else this.addFree(this.query());
  }

  /** The list closes a moment after the box loses focus, so a click on an option still lands. */
  protected closeSearchSoon(): void {
    setTimeout(() => this.searchOpen.set(false), 150);
  }

  protected removeLigne(key: number): void {
    this.lignes.update((all) => all.filter((l) => l.key !== key));
  }

  private loadRecents(): number[] {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]') as unknown;
      return Array.isArray(raw) ? raw.filter((n): n is number => typeof n === 'number').slice(0, 8) : [];
    } catch {
      return [];
    }
  }

  private rememberRecent(id: number): void {
    const next = [id, ...this.recentIds().filter((n) => n !== id)].slice(0, 8);
    this.recentIds.set(next);
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
      /* private mode: recents just are not kept */
    }
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length > 0) this.piecesJointes.update((all) => [...all, ...files].slice(0, 10));
  }

  protected patchLigne(key: number, patch: Partial<LigneForm>): void {
    this.lignes.update((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  protected pickArticle(key: number, articleId: number | null): void {
    const article = articleId === null ? null : this.options()?.articles.find((a) => a.id === articleId);
    this.patchLigne(key, article ? { articleId, libelle: article.nom, unite: article.unite } : { articleId: null });
  }

  protected onPhoto(key: number, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.patchLigne(key, { photo: file });
  }

  /** Click on a line that already has a photo: shows it (zoomable) instead of reopening the file picker. */
  protected openPreview(key: number): void {
    const photo = this.lignes().find((l) => l.key === key)?.photo;
    if (!photo) return;
    this.revokePreview();
    this.previewUrl.set(URL.createObjectURL(photo));
    this.previewTarget.set({ kind: 'ligne', key });
  }

  /** Click on an attached file: an image opens in the preview (with « Remplacer »), any other file opens in a new tab. */
  protected openPiece(index: number): void {
    const file = this.piecesJointes()[index];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      this.revokePreview();
      this.previewUrl.set(URL.createObjectURL(file));
      this.previewTarget.set({ kind: 'piece', index });
      return;
    }
    const url = URL.createObjectURL(file);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  protected closePreview(): void {
    this.revokePreview();
    this.previewTarget.set(null);
  }

  /** « Remplacer » in the preview: opens the file picker for that line or attachment; the preview closes once a new image is chosen. */
  protected replacePhoto(): void {
    this.replaceInput()?.nativeElement.click();
  }

  protected onReplace(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    const target = this.previewTarget();
    input.value = '';
    if (!file || !target) return;
    if (target.kind === 'ligne') this.patchLigne(target.key, { photo: file });
    else this.piecesJointes.update((all) => all.map((f, i) => (i === target.index ? file : f)));
    this.closePreview();
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  private revokePreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
  }

  protected onPieces(event: Event): void {
    const files = Array.from((event.target as HTMLInputElement).files ?? []);
    this.piecesJointes.update((all) => [...all, ...files].slice(0, 10));
    (event.target as HTMLInputElement).value = '';
  }

  protected removePiece(index: number): void {
    this.piecesJointes.update((all) => all.filter((_, i) => i !== index));
  }

  protected submit(): void {
    if (!this.valid() || this.sending()) return;
    const body = new FormData();
    body.append('projetId', String(this.projetId()));
    if (this.siteId() !== null) body.append('siteId', String(this.siteId()));
    if (this.dateSouhaitee()) body.append('dateSouhaitee', this.dateSouhaitee());
    body.append('urgence', this.urgence());
    body.append('justification', this.justification().trim());
    this.lignes().forEach((ligne, i) => {
      if (ligne.articleId !== null) {
        body.append(`lignes[${i}][articleId]`, String(ligne.articleId));
      } else {
        body.append(`lignes[${i}][libelle]`, ligne.libelle.trim());
        body.append(`lignes[${i}][unite]`, ligne.unite);
      }
      body.append(`lignes[${i}][quantite]`, ligne.quantite);
      if (ligne.photo) body.append(`lignes[${i}][photo]`, ligne.photo);
    });
    this.piecesJointes().forEach((file, i) => body.append(`piecesJointes[${i}]`, file));

    this.sending.set(true);
    this.error.set(null);
    this.service.create(body).subscribe({
      next: (demande) => {
        this.sending.set(false);
        this.unsaved.markSaved();
        this.notifications.success(`Demande ${demande.numero} envoyée : la direction va valider le besoin.`);
        this.router.navigate(['/achats/demandes', demande.id], { state: { justCreated: true } });
      },
      error: () => this.sending.set(false),
    });
  }
}
