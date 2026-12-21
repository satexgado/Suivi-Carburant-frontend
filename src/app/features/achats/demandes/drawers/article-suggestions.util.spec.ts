import { suggestionsArticles } from './article-suggestions.util';

describe('suggestionsArticles', () => {
  const catalogue = [{ label: 'Gants isolants' }, { label: 'Casque de chantier' }, { label: 'Échelle isolante' }];

  it('proposes the closest names first, whatever the accents and plurals', () => {
    expect(suggestionsArticles('gant isolant', catalogue).map((a) => a.label)).toEqual(['Gants isolants', 'Échelle isolante']);
    expect(suggestionsArticles('ECHELLE', catalogue).map((a) => a.label)).toEqual(['Échelle isolante']);
  });

  it('proposes nothing when nothing looks like it', () => {
    expect(suggestionsArticles('groupe électrogène', catalogue)).toEqual([]);
  });
});
