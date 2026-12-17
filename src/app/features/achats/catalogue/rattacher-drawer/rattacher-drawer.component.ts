import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CatalogueService } from '../catalogue.service';
import { AchatArticle, ModeSuivi, NomARattacher } from '../../../../core/models/achats/article.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';

/**
 * « Rattacher au catalogue »: the names typed freely by requesters, each tied to a catalogue article (every request line carrying the name is linked).
 * Shared by the Catalogue and the Accueil. « Créer l'article » is the caller's business (`createRequested`): the article form lives in the Catalogue.
 */
@Component({
  selector: 'app-rattacher-drawer',
  imports: [FormsModule, PreviewDrawerComponent],
  templateUrl: './rattacher-drawer.component.html',
  styleUrls: ['../drw.scss', './rattacher-drawer.component.scss'],
})
export class RattacherDrawerComponent {
  private readonly service = inject(CatalogueService);
  private readonly notifications = inject(NotificationService);

  readonly open = input(false);
  readonly closed = output<void>();
  /** A name was linked: the counts of the caller are out of date. */
  readonly changed = output<void>();
  readonly createRequested = output<NomARattacher>();

  protected readonly noms = signal<NomARattacher[]>([]);
  protected readonly loading = signal(false);
  protected readonly busyLink = signal<string | null>(null);
  private readonly activeArticles = signal<AchatArticle[]>([]);
  private readonly choices = signal<Record<string, number | null>>({});

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.load());
    });
  }

  private load(): void {
    this.loading.set(true);
    this.service.aRattacher().subscribe({
      next: (noms) => {
        this.noms.set(noms);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.service.articles({ actif: '1', per_page: 100 }).subscribe((r) => this.activeArticles.set(r.data));
  }

  protected modeLabel(mode: ModeSuivi | null): string {
    if (mode === null) return 'Suivi à définir';
    return mode === 'unite' ? "À l'unité" : 'En quantité';
  }

  protected candidates(nom: NomARattacher): AchatArticle[] {
    // A name with no mode yet (a new article) can go to any article: the line takes the article's mode.
    return nom.modeSuivi === null ? this.activeArticles() : this.activeArticles().filter((a) => a.modeSuivi === nom.modeSuivi);
  }

  protected choiceFor(nom: NomARattacher): number | null {
    return this.choices()[nom.libelle] ?? null;
  }

  protected choose(nom: NomARattacher, articleId: number | null): void {
    this.choices.update((c) => ({ ...c, [nom.libelle]: articleId }));
  }

  protected lier(nom: NomARattacher): void {
    this.link(nom.libelle, this.choiceFor(nom));
  }

  /** Public: the Catalogue links the name of a request line to the article it has just created. */
  link(libelle: string, articleId: number | null): void {
    if (articleId === null) return;
    this.busyLink.set(libelle);
    this.service.rattacher(libelle, articleId).subscribe({
      next: (result) => {
        this.busyLink.set(null);
        this.notifications.success(
          result.rattachees > 0
            ? `« ${libelle} » rattaché au catalogue (${result.rattachees} ligne${result.rattachees > 1 ? 's' : ''}).`
            : 'Aucune ligne rattachée : le mode de suivi de cet article ne correspond pas.',
        );
        this.changed.emit();
        if (this.open()) this.load();
      },
      error: () => this.busyLink.set(null),
    });
  }
}
