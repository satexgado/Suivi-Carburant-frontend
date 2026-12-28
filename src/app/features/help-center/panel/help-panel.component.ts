import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { Subscription, catchError, debounceTime, filter, map, of, switchMap } from 'rxjs';
import { HelpArticle, articlesDeLEcran, articlesFrequents } from '../../../core/config/help-articles';
import { HelpContentService } from '../../../core/services/help-content.service';
import { HelpPanelService } from '../../../core/services/help-panel.service';
import { HelpSection } from '../../../core/utils/help-markdown.util';
import { HelpPassage } from '../../../core/utils/help-search.util';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { HelpBlocksComponent } from '../blocks/help-blocks.component';
import { HelpQuestionComponent } from '../question/help-question.component';

/**
 * « Aide sur cet écran »: a side panel (from the bottom on a phone) over the page on display, which stays as it is — a form being filled
 * in is not lost. It shows how to do the main thing here, then the other questions; each opens inside the panel.
 */
@Component({
  selector: 'app-help-panel',
  imports: [RouterLink, PreviewDrawerComponent, HelpBlocksComponent, HelpQuestionComponent],
  templateUrl: './help-panel.component.html',
  styleUrl: './help-panel.component.scss',
})
export class HelpPanelComponent {
  protected readonly panneau = inject(HelpPanelService);
  private readonly contenu = inject(HelpContentService);
  private readonly router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly ici = computed(() => articlesDeLEcran(this.url(), this.contenu.articles()));
  /** The article opened from the panel; null = the one of the screen. */
  protected readonly choisi = signal<HelpArticle | null>(null);
  protected readonly article = computed<HelpArticle | null>(() => this.choisi() ?? this.ici()[0] ?? null);
  protected readonly titre = computed(() => {
    const a = this.article();
    return a ? (this.choisi() ? a.titre : (a.court ?? a.titre)) : 'Que cherchez-vous ?';
  });
  protected readonly autres = computed(() => {
    const ici = this.ici();
    return (ici.length ? ici : articlesFrequents(this.contenu.articles(), 5)).filter((a) => a.id !== this.article()?.id);
  });

  protected readonly sections = signal<HelpSection[] | null>(null);
  protected readonly erreur = signal(false);
  private lecture: Subscription | null = null;

  /** From the screen's article: the steps to follow (or what the screen is for) and one tip. An article opened on purpose is shown whole. */
  protected readonly montrees = computed<HelpSection[]>(() => {
    const s = this.sections() ?? [];
    if (this.choisi()) return s;
    const etapes = s.find((x) => x.blocs.some((b) => b.genre === 'etapes')) ?? s[0];
    return etapes ? [etapes] : [];
  });

  protected readonly q = signal('');
  protected readonly resultats = toSignal<{ passages: HelpPassage[]; echec: boolean } | null>(
    toObservable(this.q).pipe(
      debounceTime(150),
      switchMap((q) =>
        q.trim()
          ? this.contenu.chercher(q).pipe(
              map((passages) => ({ passages: this.unParArticle(passages), echec: false })),
              catchError(() => of({ passages: [], echec: true })),
            )
          : of(null),
      ),
    ),
    { initialValue: null },
  );

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.panneau.fermer());
    // Each opening starts from the screen on display.
    effect(() => {
      if (!this.panneau.ouvert()) return;
      untracked(() => {
        this.choisi.set(null);
        this.q.set('');
      });
    });
    effect(() => {
      const article = this.article();
      const ouvert = this.panneau.ouvert();
      untracked(() => {
        if (ouvert) this.lire(article);
      });
    });
  }

  protected lire(article: HelpArticle | null): void {
    this.lecture?.unsubscribe();
    this.sections.set(null);
    this.erreur.set(false);
    if (!article) return;
    this.lecture = this.contenu.lire(article).subscribe({
      next: (d) => this.sections.set(d.sections),
      error: () => this.erreur.set(true),
    });
  }

  protected ouvrir(article: HelpArticle | null): void {
    this.q.set('');
    this.choisi.set(article);
    document.querySelector('.hp__corps')?.scrollTo({ top: 0 });
  }

  protected demander(): void {
    this.panneau.demander(this.article()?.titre ?? '');
  }

  /** The panel is narrow: one line per article, its closest passage. */
  private unParArticle(passages: HelpPassage[]): HelpPassage[] {
    const vus = new Set<string>();
    return passages.filter((p) => !vus.has(p.article.id) && !!vus.add(p.article.id)).slice(0, 8);
  }
}
