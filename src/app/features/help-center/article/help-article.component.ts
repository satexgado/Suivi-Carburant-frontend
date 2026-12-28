import { DOCUMENT, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, map } from 'rxjs';
import { HELP_MODULES, HelpArticle, HelpModuleKey } from '../../../core/config/help-articles';
import { PageTitleStrategy } from '../../../core/routing/page-title.strategy';
import { HelpContentService } from '../../../core/services/help-content.service';
import { HelpPanelService } from '../../../core/services/help-panel.service';
import { HelpSection, minutesDeLecture } from '../../../core/utils/help-markdown.util';
import { CrumbsComponent } from '../../../shared/ui/crumbs/crumbs.component';
import { HelpBlocksComponent } from '../blocks/help-blocks.component';

/** One article: the menu of the modules, the text, and « Sur cette page » / « Voir aussi ». */
@Component({
  selector: 'app-help-article',
  imports: [RouterLink, CrumbsComponent, HelpBlocksComponent],
  templateUrl: './help-article.component.html',
  styleUrl: './help-article.component.scss',
  host: { '(window:scroll)': 'reperer()' },
})
export class HelpArticleComponent {
  private readonly contenu = inject(HelpContentService);
  protected readonly panneau = inject(HelpPanelService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly titreOnglet = inject(Title);
  private readonly document = inject(DOCUMENT);

  protected readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id'))));
  private readonly fragment = toSignal(this.route.fragment);
  /** Missing = unknown, or about a screen this account cannot open: the page says the same thing for both. */
  protected readonly article = computed(() => this.contenu.article(this.id()));
  protected readonly module = computed(() => HELP_MODULES.find((m) => m.key === this.article()?.module) ?? null);
  protected readonly trail = computed(() => [{ label: 'Centre d’aide', link: '/aide' }]);
  protected readonly voirAussi = computed(() =>
    (this.article()?.voirAussi ?? [])
      .map((id) => this.contenu.article(id))
      .filter((a): a is HelpArticle => !!a)
      .slice(0, 4),
  );
  protected readonly modules = computed(() =>
    HELP_MODULES.map((m) => ({ ...m, articles: this.contenu.articles().filter((a) => a.module === m.key) })).filter((m) => m.articles.length > 0),
  );

  protected readonly sections = signal<HelpSection[] | null>(null);
  protected readonly erreur = signal(false);
  protected readonly sommaire = computed(() => (this.sections() ?? []).filter((s) => s.titre));
  protected readonly minutes = computed(() => minutesDeLecture(this.sections() ?? []));
  protected readonly active = signal('');
  protected readonly sommaireOuvert = signal(false);
  protected readonly merci = signal(false);
  /** The part asked for, and where the page stopped: it stays the lit one until the reader scrolls (a short article cannot bring it to the top). */
  private demande: { y: number } | null = null;
  private lecture: Subscription | null = null;

  constructor() {
    effect(() => {
      const article = this.article();
      untracked(() => this.lire(article));
    });
    effect(() => {
      const fragment = this.fragment();
      if (this.sections()) untracked(() => this.aller(fragment ?? ''));
    });
    inject(DestroyRef).onDestroy(() => this.lecture?.unsubscribe());
  }

  protected icone(cle: HelpModuleKey): string {
    return HELP_MODULES.find((m) => m.key === cle)?.icon ?? '';
  }

  protected lire(article: HelpArticle | undefined): void {
    this.lecture?.unsubscribe();
    this.sections.set(null);
    this.erreur.set(false);
    this.merci.set(false);
    this.sommaireOuvert.set(false);
    if (!article) return;
    this.titreOnglet.setTitle(PageTitleStrategy.compose(`${article.titre} · Aide`));
    this.lecture = this.contenu.lire(article).subscribe({
      next: (d) => {
        this.sections.set(d.sections);
        this.active.set(d.sections.find((s) => s.titre)?.id ?? '');
      },
      error: () => this.erreur.set(true),
    });
  }

  protected chercher(q: string): void {
    if (q.trim()) void this.router.navigate(['/aide'], { queryParams: { q: q.trim() } });
  }

  /** The part being read: the last heading above the upper third of the window; at the very bottom, the last one. */
  protected reperer(): void {
    const parties = this.sommaire();
    if (!parties.length) return;
    if (this.demande && Math.abs(window.scrollY - this.demande.y) < 4) return;
    this.demande = null;
    const fin = window.innerHeight + window.scrollY >= this.document.documentElement.scrollHeight - 4;
    let active = parties[0].id;
    for (const s of parties) {
      const haut = this.document.getElementById(s.id)?.getBoundingClientRect().top;
      if (haut !== undefined && haut <= window.innerHeight / 3) active = s.id;
    }
    this.active.set(fin && window.scrollY > 0 ? parties[parties.length - 1].id : active);
  }

  /** The part already in the address, clicked again: no navigation happens, so nothing else would bring it back. */
  protected revenir(id: string): void {
    if (this.fragment() === id) this.aller(id);
  }

  /** Once the text is drawn: to the part named in the address, else to the top. */
  private aller(id: string): void {
    setTimeout(() => {
      this.demande = null;
      const cible = id ? this.document.getElementById(id) : null;
      if (!cible) {
        if (!id) window.scrollTo?.({ top: 0, behavior: 'instant' });
        return;
      }
      // Instant: the page scrolls smoothly by default, and the place where it stops is read just below.
      cible.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      cible.focus({ preventScroll: true });
      this.active.set(id);
      this.demande = { y: window.scrollY };
      // Shows which part it is even when the page had no room to move.
      cible.classList.remove('ha__vise');
      void cible.offsetWidth;
      cible.classList.add('ha__vise');
    });
  }
}
