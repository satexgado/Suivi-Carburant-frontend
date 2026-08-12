import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, map, of, shareReplay, tap } from 'rxjs';
import { HelpChapter } from '../../../core/config/help-chapters';
import { HelpChapterContent, HelpSearchResult } from '../../../core/models/help/help-content.model';
import { parseSimpleMarkdown } from '../../../core/utils/simple-markdown.util';
import { NetworkStatusService } from '../../../core/services/network-status.service';

/**
 * Fetches src assets served from public/help/*.md (editable by hand, no rebuild needed in dev).
 * Bloc 2 PWA: served network-first with an offline fallback from the service worker's
 * `freshness` cache (see ngsw-config.json).
 */
@Injectable({ providedIn: 'root' })
export class HelpContentService {
  private readonly http = inject(HttpClient);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly cache = new Map<string, Observable<HelpChapterContent>>();

  getChapter(chapter: HelpChapter): Observable<HelpChapterContent> {
    let request$ = this.cache.get(chapter.id);
    if (!request$) {
      request$ = this.http.get(`/help/${chapter.mdFile}`, { responseType: 'text' }).pipe(
        tap(() => this.networkStatus.markReferenceDataFromCache()),
        map((markdown) => ({ chapter, markdown, html: parseSimpleMarkdown(markdown) })),
        shareReplay(1)
      );
      this.cache.set(chapter.id, request$);
    }
    return request$;
  }

  /** Scans title + raw markdown of every visible chapter — good enough for a help center's worth of content. */
  search(chapters: HelpChapter[], term: string): Observable<HelpSearchResult[]> {
    const normalized = term.trim().toLowerCase();
    if (!normalized || chapters.length === 0) {
      return of([]);
    }

    return forkJoin(chapters.map((chapter) => this.getChapter(chapter))).pipe(
      map((contents) =>
        contents
          .filter((content) => content.chapter.title.toLowerCase().includes(normalized) || content.markdown.toLowerCase().includes(normalized))
          .map((content) => ({ chapter: content.chapter, excerpt: this.buildExcerpt(content.markdown, normalized) }))
      )
    );
  }

  private buildExcerpt(markdown: string, term: string): string {
    const plain = markdown.replace(/[#*-]/g, ' ').replace(/\s+/g, ' ').trim();
    const index = plain.toLowerCase().indexOf(term);
    if (index === -1) {
      return `${plain.slice(0, 120)}…`;
    }
    const start = Math.max(0, index - 40);
    return `${start > 0 ? '…' : ''}${plain.slice(start, start + 120)}…`;
  }
}
