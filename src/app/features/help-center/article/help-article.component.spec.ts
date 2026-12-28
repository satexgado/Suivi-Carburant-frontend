import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HELP_ARTICLES } from '../../../core/config/help-articles';
import { HelpContentService } from '../../../core/services/help-content.service';
import { parseHelpArticle } from '../../../core/utils/help-markdown.util';
import { HelpArticleComponent } from './help-article.component';

const attendre = () => new Promise((r) => setTimeout(r, 20));

describe('HelpArticleComponent — « Sur cette page »', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps the part clicked, even when the page is already at the bottom, until the reader scrolls', async () => {
    const article = HELP_ARTICLES.find((a) => a.id === 'rendre-transferer')!;
    const sections = parseHelpArticle('## Un\n\na\n\n## Deux\n\nb\n\n## Trois\n\nc');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'aide/:id', component: HelpArticleComponent }]),
        { provide: HelpContentService, useValue: { articles: signal([article]), article: () => article, lire: () => of({ article, sections }) } },
      ],
    });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const h = await RouterTestingHarness.create('/aide/rendre-transferer');
    await attendre();
    h.detectChanges();
    const racine = h.routeNativeElement!;
    const actif = () => racine.querySelector('.ha__sommaire .actif')?.textContent;
    const y = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(160);

    racine.querySelectorAll<HTMLElement>('.ha__sommaire a')[1].click();
    await attendre();
    window.dispatchEvent(new Event('scroll'));
    h.detectChanges();
    expect(actif()).toBe('Deux');

    y.mockReturnValue(400);
    window.dispatchEvent(new Event('scroll'));
    h.detectChanges();
    expect(actif()).toBe('Trois');
  });
});
