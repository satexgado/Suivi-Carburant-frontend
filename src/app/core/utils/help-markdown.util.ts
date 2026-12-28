/**
 * Reads the help articles (public/help/*.md) into blocks the screens draw themselves — deliberately not a full Markdown parser.
 * Understood: `##` sections, paragraphs, `-` lists, `1.` lists, **bold**, *italic*, `code`, and two boxes:
 *
 *     > [!astuce] Titre          > [!attention] Titre
 *     > Le texte.                > Le texte.
 *
 * A numbered item written « **Titre** — texte » is drawn as a step with its title. The inline HTML is safe for [innerHTML]: the text is
 * escaped first and only strong/em/code are added (first-party static files anyway, never user input).
 */

export interface HelpStep {
  titre: string | null;
  html: string;
}

export type HelpBlock =
  | { genre: 'texte'; html: string }
  | { genre: 'liste'; items: string[] }
  | { genre: 'etapes'; items: HelpStep[] }
  | { genre: 'note'; ton: 'astuce' | 'attention'; titre: string; html: string };

export interface HelpSection {
  /** Anchor, unique in the article; '' for the text before the first heading. */
  id: string;
  titre: string;
  blocs: HelpBlock[];
  /** Everything the section says, without markup: what the search reads. */
  texte: string;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function inline(text: string): string {
  return escapeHtml(text)
    .split(/(`[^`]+`)/)
    .map((part) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 2
        ? `<code>${part.slice(1, -1)}</code>`
        : part.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(«])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>'),
    )
    .join('');
}

function plain(text: string): string {
  return text.replace(/\*\*|`/g, '').replace(/(^|[\s(«])\*([^*\s][^*]*)\*/g, '$1$2');
}

export function ancre(titre: string): string {
  return (
    titre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'partie'
  );
}

export function parseHelpArticle(markdown: string): HelpSection[] {
  const sections: HelpSection[] = [{ id: '', titre: '', blocs: [], texte: '' }];
  const vus = new Map<string, number>();
  const textes: string[][] = [[]];
  const courant = () => sections[sections.length - 1];
  const ajouter = (bloc: HelpBlock) => courant().blocs.push(bloc);
  const dire = (t: string) => textes[textes.length - 1].push(t);
  let paragraphe: string[] = [];
  let note: { ton: 'astuce' | 'attention'; titre: string; lignes: string[] } | null = null;

  const clore = () => {
    if (paragraphe.length) {
      ajouter({ genre: 'texte', html: inline(paragraphe.join(' ')) });
      dire(plain(paragraphe.join(' ')));
      paragraphe = [];
    }
    if (note) {
      const texte = note.lignes.join(' ');
      ajouter({ genre: 'note', ton: note.ton, titre: note.titre, html: inline(texte) });
      dire(`${note.titre} : ${plain(texte)}`);
      note = null;
    }
  };

  for (const brute of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const ligne = brute.trim();
    const dernier = () => (paragraphe.length || note ? null : courant().blocs[courant().blocs.length - 1]);

    if (ligne === '') {
      clore();
      continue;
    }

    const titre = /^##+\s+(.*)$/.exec(ligne);
    if (titre) {
      clore();
      const base = ancre(titre[1]);
      const n = (vus.get(base) ?? 0) + 1;
      vus.set(base, n);
      sections.push({ id: n > 1 ? `${base}-${n}` : base, titre: plain(titre[1]), blocs: [], texte: '' });
      textes.push([]);
      continue;
    }

    const citation = /^>\s?(.*)$/.exec(ligne);
    if (citation) {
      const entete = /^\[!(astuce|attention)\]\s*(.*)$/.exec(citation[1]);
      if (entete) {
        clore();
        note = { ton: entete[1] as 'astuce' | 'attention', titre: plain(entete[2]), lignes: [] };
      } else if (note) {
        note.lignes.push(citation[1]);
      } else {
        paragraphe.push(citation[1]);
      }
      continue;
    }

    const puce = /^[-*]\s+(.*)$/.exec(ligne);
    if (puce) {
      clore();
      const bloc = dernier();
      if (bloc?.genre === 'liste') bloc.items.push(inline(puce[1]));
      else ajouter({ genre: 'liste', items: [inline(puce[1])] });
      dire(plain(puce[1]));
      continue;
    }

    const etape = /^\d+\.\s+(.*)$/.exec(ligne);
    if (etape) {
      clore();
      const decoupe = /^\*\*(.+?)\*\*\s*(?:—\s*(.*))?$/.exec(etape[1]);
      const item: HelpStep = decoupe ? { titre: plain(decoupe[1]), html: inline(decoupe[2] ?? '') } : { titre: null, html: inline(etape[1]) };
      const bloc = dernier();
      if (bloc?.genre === 'etapes') bloc.items.push(item);
      else ajouter({ genre: 'etapes', items: [item] });
      dire(decoupe ? `${plain(decoupe[1])} : ${plain(decoupe[2] ?? '')}` : plain(etape[1]));
      continue;
    }

    if (note) clore();
    paragraphe.push(ligne);
  }
  clore();

  return sections.map((s, i) => ({ ...s, texte: textes[i].join(' ') })).filter((s) => s.titre !== '' || s.blocs.length > 0);
}

/** Reading time in whole minutes (180 words a minute, never less than one). */
export function minutesDeLecture(sections: HelpSection[]): number {
  const mots = sections.reduce((n, s) => n + s.texte.split(/\s+/).filter(Boolean).length, 0);
  return Math.max(1, Math.round(mots / 180));
}
