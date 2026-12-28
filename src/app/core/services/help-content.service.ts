import { Injectable, computed, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, map, of, shareReplay, tap, throwError } from 'rxjs';
import { HELP_ARTICLES, HelpArticle } from '../config/help-articles';
import { parseHelpArticle } from '../utils/help-markdown.util';
import { HelpDocument, HelpPassage, chercherPassages } from '../utils/help-search.util';
import { canSeeGatedItem } from '../utils/help-visibility.util';
import { AuthService } from './auth.service';
import { NetworkStatusService } from './network-status.service';
import { SKIP_ERROR_HANDLING } from './http/api-error.util';

/**
 * The texts of the help centre: public/help/{id}.md, edited by hand. Offline, the service worker serves the last copy read
 * (`help-center` data group of ngsw-config.json).
 */
@Injectable({ providedIn: 'root' })
export class HelpContentService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly cache = new Map<string, Observable<HelpDocument>>();
  private readonly user = toSignal(this.auth.currentUser$);

  /** The articles about screens this account can open. */
  readonly articles = computed<HelpArticle[]>(() => {
    this.user();
    return HELP_ARTICLES.filter((a) => canSeeGatedItem(a, this.auth));
  });

  article(id: string | null | undefined): HelpArticle | undefined {
    return this.articles().find((a) => a.id === id);
  }

  lire(article: HelpArticle): Observable<HelpDocument> {
    let lecture = this.cache.get(article.id);
    if (!lecture) {
      // The screens say it in place when an article cannot be read: no toast on top.
      lecture = this.http.get(`/help/${article.id}.md`, { responseType: 'text', headers: new HttpHeaders({ [SKIP_ERROR_HANDLING]: 'true' }) }).pipe(
        tap(() => this.networkStatus.markReferenceDataFromCache()),
        map((markdown) => ({ article, sections: parseHelpArticle(markdown) })),
        catchError((e: unknown) => {
          // A failure is not kept: the next try asks again.
          this.cache.delete(article.id);
          return throwError(() => e);
        }),
        shareReplay(1),
      );
      this.cache.set(article.id, lecture);
    }
    return lecture;
  }

  /** Looks in every visible article; one that cannot be read is left out, unless none can. */
  chercher(recherche: string): Observable<HelpPassage[]> {
    const articles = this.articles();
    if (!articles.length || !recherche.trim()) return of([]);
    return forkJoin(articles.map((a) => this.lire(a).pipe(catchError(() => of(null))))).pipe(
      map((lus) => {
        const documents = lus.filter((d): d is HelpDocument => d !== null);
        if (!documents.length) throw new Error('Aide indisponible');
        return chercherPassages(documents, recherche);
      }),
    );
  }
}
