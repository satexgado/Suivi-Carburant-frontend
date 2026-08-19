import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { OnboardingService } from '../../core/services/onboarding.service';
import { ChecklistVisibilityService } from '../../core/services/checklist-visibility.service';
import { NotificationService } from '../../core/services/notification.service';
import { HelpChapter, HELP_CHAPTERS } from '../../core/config/help-chapters';
import { canSeeGatedItem } from '../../core/utils/help-visibility.util';
import { HelpChapterContent, HelpSearchResult } from '../../core/models/help/help-content.model';
import { HelpContentService } from './data/help-content.service';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';

/**
 * Full page rather than a slide-over — there's enough content (9 chapters, search) that
 * it reads better with real page real estate, same call as Statistiques et Analyse /
 * Import-Export. Content itself lives in public/help/*.md, editable without touching
 * this component (see HelpContentService).
 */
@Component({
  selector: 'app-help-center',
  imports: [RouterLink, DsCardComponent],
  templateUrl: './help-center.component.html',
  styleUrl: './help-center.component.scss',
})
export class HelpCenterComponent implements OnInit {
  protected readonly authService = inject(AuthService);
  private readonly helpContentService = inject(HelpContentService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly onboardingService = inject(OnboardingService);
  protected readonly checklistVisibility = inject(ChecklistVisibilityService);
  private readonly notifications = inject(NotificationService);

  /** true si ce centre d'aide est monté à /portal/aide, false pour /aide (back-office) — HelpCenterComponent est recréé par Angular à chaque changement entre les deux routes, donc ce n'est jamais la même instance. */
  private readonly isPortalContext = this.router.url.startsWith('/portal');

  protected readonly chapters = computed(() =>
    HELP_CHAPTERS.filter(
      (chapter) =>
        canSeeGatedItem(chapter, this.authService) &&
        (!chapter.route || chapter.route.startsWith('/portal') === this.isPortalContext)
    )
  );

  protected readonly activeChapterId = signal<string | null>(null);
  protected readonly activeContent = signal<HelpChapterContent | null>(null);
  protected readonly loading = signal(false);

  protected readonly searchTerm = signal('');
  protected readonly searchResults = signal<HelpSearchResult[] | null>(null);
  protected readonly searching = signal(false);

  ngOnInit(): void {
    const visible = this.chapters();
    const requested = this.route.snapshot.queryParamMap.get('chapter');
    const initial = visible.find((c) => c.id === requested) ?? visible[0];
    if (initial) {
      this.selectChapter(initial);
    }
  }

  protected selectChapter(chapter: HelpChapter): void {
    this.activeChapterId.set(chapter.id);
    this.searchTerm.set('');
    this.searchResults.set(null);
    this.loading.set(true);
    this.helpContentService.getChapter(chapter).subscribe({
      next: (content) => {
        this.activeContent.set(content);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected onSearchInput(term: string): void {
    this.searchTerm.set(term);
    if (!term.trim()) {
      this.searchResults.set(null);
      return;
    }
    this.searching.set(true);
    this.helpContentService.search(this.chapters(), term).subscribe({
      next: (results) => {
        this.searchResults.set(results);
        this.searching.set(false);
      },
      error: () => this.searching.set(false),
    });
  }

  protected selectSearchResult(result: HelpSearchResult): void {
    this.selectChapter(result.chapter);
  }

  protected onRestartTour(): void {
    this.onboardingService.restart().subscribe({
      next: () => this.notifications.success('La visite guidée reprend — regardez en haut à gauche.'),
      error: () => this.notifications.error('Impossible de relancer la visite guidée.'),
    });
  }

  protected onReopenChecklist(): void {
    this.checklistVisibility.show();
    this.router.navigateByUrl('/dashboard');
  }
}
