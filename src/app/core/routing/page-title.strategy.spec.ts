import { ActivatedRouteSnapshot } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { PageTitleStrategy } from './page-title.strategy';

const node = (title: string | undefined, child: ActivatedRouteSnapshot | null = null) =>
  ({ data: title === undefined ? {} : { title }, firstChild: child }) as unknown as ActivatedRouteSnapshot;

describe('PageTitleStrategy', () => {
  it('names the tab after the deepest route title', () => {
    const tree = node(undefined, node('Achats', node('Traitement')));
    expect(PageTitleStrategy.compose(PageTitleStrategy.screenTitle(tree))).toBe('Traitement · Suivi Carburant');
  });

  it('keeps a parent title when the child has none', () => {
    expect(PageTitleStrategy.screenTitle(node('Accueil', node(undefined)))).toBe('Accueil');
  });

  it('falls back to the application name', () => {
    expect(PageTitleStrategy.compose(PageTitleStrategy.screenTitle(node(undefined)))).toBe('Suivi Carburant');
    expect(PageTitleStrategy.compose(PageTitleStrategy.screenTitle(node('   ')))).toBe('Suivi Carburant');
  });
});
