import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MaterielService } from '../materiel.service';
import { ParArticleComponent } from './par-article.component';

const article = (id: number, nom: string, mauvais = 0) => ({ id, code: `EPI-${id}`, nom, categorie: id === 3 ? 'Outillage' : 'Protection', unite: 'pièce', modeSuivi: 'unite', quantite: 9, mauvais });

function build() {
  const parArticle = vi.fn((id: number | null) => of({ articles: [article(1, 'Casque', 3), article(2, 'Gants'), article(3, 'Échelle')], detail: { ...article(id ?? 1, 'x'), resume: { pieces: 0 }, pieces: [], repartition: [], receptions: [] }, prixVisibles: false }));
  TestBed.configureTestingModule({
    imports: [ParArticleComponent],
    providers: [provideRouter([]), { provide: MaterielService, useValue: { parArticle } }],
  });
  TestBed.overrideComponent(ParArticleComponent, { set: { template: '' } });
  const c = TestBed.createComponent(ParArticleComponent).componentInstance;
  c.ngOnInit();
  return { c, parArticle };
}

describe('ParArticleComponent: the article picker', () => {
  beforeEach(() => localStorage.clear());

  it('lists what to watch first, then the recent ones, then the rest, nothing twice', async () => {
    localStorage.setItem('achats.par-article.recents', '[2]');
    const { c, parArticle } = build();

    expect(parArticle).toHaveBeenCalledWith(2);
    const s = await firstValueFrom(c['suggestions']());
    expect(s.contextual!.options.map((o) => o.label)).toEqual(['Casque']);
    expect(s.recents.map((o) => o.label)).toEqual(['Gants']);
    expect((await firstValueFrom(c['page'](0, 100))).map((o) => o.label)).toEqual(['Échelle']);
    expect(s.contextual!.options[0].hint).toBe('9 · 3 mauvais');
    expect(s.contextual!.options[0].keywords).toBe('EPI-1');
  });

  it('remembers the chosen article and follows the category filter', async () => {
    const { c } = build();

    c['choose'](3);
    expect(JSON.parse(localStorage.getItem('achats.par-article.recents')!)).toEqual([3, 1]);
    c['categorie'].set('Protection');
    expect(c['options']().map((o) => o.label)).toEqual(['Casque', 'Gants']);
    expect(c['choisi']()?.label).toBe('Échelle');
  });
});
