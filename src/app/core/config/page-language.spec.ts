import { readFileSync } from 'node:fs';

// The interface is in French: a page declared « en » makes a screen reader read every word with English rules (WCAG 3.1.1).
describe('page language', () => {
  it.each(['src/index.html', 'src/index.prod.html'])('%s declares the page as French', (file) => {
    expect(readFileSync(file, 'utf8')).toMatch(/<html[^>]*\blang="fr"/);
  });
});
