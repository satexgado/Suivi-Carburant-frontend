import { Component, ElementRef, HostListener, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { HELP_MODULES, HELP_NOUVEAUTES, HELP_RECHERCHES, HelpModuleKey, articlesFrequents } from '../../core/config/help-articles';
import { HelpContentService } from '../../core/services/help-content.service';
import { HelpPanelService } from '../../core/services/help-panel.service';
import { OnboardingService } from '../../core/services/onboarding.service';
import { HelpPassage, compterParModule } from '../../core/utils/help-search.util';

interface Recherche {
  etat: 'charge' | 'pret' | 'echec';
  passages: HelpPassage[];
}

/** Articles listed on a module's card; the rest is behind « Tout le module ». */
const PAR_CARTE = 4;

/**
 * The front page of the help centre (search, frequent questions, modules) and its results. The search and the module live in the address
 * (?q=, ?module=), so « back » returns to the results after reading an article.
 */
@Component({
  selector: 'app-help-center',
  imports: [RouterLink, DatePipe],
  templateUrl: './help-center.component.html',
  styleUrl: './help-center.component.scss',
})
export class HelpCenterComponent {
  private readonly contenu = inject(HelpContentService);
  protected readonly panneau = inject(HelpPanelService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly onboarding = inject(OnboardingService);
  private readonly champ = viewChild<ElementRef<HTMLInputElement>>('champ');

  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  /** What is typed; follows the address, except while typing. */
  protected readonly q = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  protected readonly module = computed<HelpModuleKey | null>(() => HELP_MODULES.find((m) => m.key === this.params().get('module'))?.key ?? null);
  protected readonly cherche = computed(() => this.q().trim() !== '');
  protected readonly enListe = computed(() => this.cherche() || this.module() !== null);

  protected readonly modules = computed(() =>
    HELP_MODULES.map((m) => {
      const articles = this.contenu.articles().filter((a) => a.module === m.key);
      return { ...m, articles, premiers: articles.slice(0, PAR_CARTE) };
    }).filter((m) => m.articles.length > 0),
  );
  protected readonly frequents = computed(() => articlesFrequents(this.contenu.articles(), 6));
  protected readonly recherches = computed(() => HELP_RECHERCHES.filter((r) => this.contenu.article(r.article)).slice(0, 5));
  protected readonly nouveautes = computed(() => HELP_NOUVEAUTES.filter((n) => this.contenu.article(n.article)).slice(0, 3));

  private readonly essai = signal(0);
  protected readonly recherche = toSignal<Recherche, Recherche>(
    toObservable(computed(() => ({ q: this.q(), essai: this.essai() }))).pipe(
      debounceTime(150),
      switchMap(({ q }) =>
        this.contenu.chercher(q).pipe(
          map((passages): Recherche => ({ etat: 'pret', passages })),
          catchError(() => of<Recherche>({ etat: 'echec', passages: [] })),
          startWith<Recherche>({ etat: 'charge', passages: [] }),
        ),
      ),
    ),
    { initialValue: { etat: 'charge', passages: [] } },
  );
  protected readonly comptes = computed(() => compterParModule(this.recherche().passages));
  protected readonly passages = computed(() => this.recherche().passages.filter((p) => !this.module() || p.article.module === this.module()));
  protected readonly nbArticles = computed(() => new Set(this.passages().map((p) => p.article.id)).size);
  protected readonly filtres = computed(() => this.modules().filter((m) => !this.cherche() || this.comptes().has(m.key)));
  protected readonly articlesDuModule = computed(() => this.modules().find((m) => m.key === this.module())?.articles ?? []);

  constructor() {
    // « Back », a link of the page: the field follows the address.
    effect(() => {
      const q = this.params().get('q') ?? '';
      untracked(() => {
        if (q !== this.q().trim()) this.q.set(q);
      });
    });
  }

  protected info(cle: HelpModuleKey) {
    return HELP_MODULES.find((m) => m.key === cle)!;
  }

  protected taper(q: string): void {
    const commencait = !this.cherche();
    this.q.set(q);
    // One step « back » leaves the search, however many letters were typed.
    void this.router.navigate([], { relativeTo: this.route, queryParams: { q: q.trim() || null }, queryParamsHandling: 'merge', replaceUrl: !commencait });
  }

  protected reessayer(): void {
    this.essai.update((n) => n + 1);
  }

  /** « / » goes to the search, unless something is being typed. */
  @HostListener('document:keydown', ['$event'])
  protected surTouche(e: KeyboardEvent): void {
    const cible = e.target as HTMLElement | null;
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || cible?.closest('input, textarea, select, [contenteditable]') || document.querySelector('.overlay-backdrop')) return;
    e.preventDefault();
    this.champ()?.nativeElement.focus();
  }

  protected visiteGuidee(): void {
    this.onboarding.restart().subscribe();
  }
}
