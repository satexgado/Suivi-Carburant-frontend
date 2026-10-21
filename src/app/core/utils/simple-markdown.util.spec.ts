import { parseSimpleMarkdown } from './simple-markdown.util';

describe('parseSimpleMarkdown', () => {
  it('turns headings, paragraphs, lists and bold text into HTML', () => {
    const html = parseSimpleMarkdown(['## Titre', '', 'Un **mot** important', 'sur deux lignes.', '', '- premier', '- **second**'].join('\n'));

    expect(html).toBe(
      ['<h3>Titre</h3>', '<p>Un <strong>mot</strong> important sur deux lignes.</p>', '<ul><li>premier</li><li><strong>second</strong></li></ul>'].join('\n'),
    );
  });

  it('escapes HTML so a chapter can never inject markup', () => {
    const html = parseSimpleMarkdown('<img src=x onerror=alert(1)> & <script>x</script>');

    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &lt;script&gt;');
  });

  it('accepts Windows line endings and "*" bullets', () => {
    expect(parseSimpleMarkdown('* un\r\n* deux')).toBe('<ul><li>un</li><li>deux</li></ul>');
  });

  it('returns nothing for an empty document', () => {
    expect(parseSimpleMarkdown('')).toBe('');
  });
});
