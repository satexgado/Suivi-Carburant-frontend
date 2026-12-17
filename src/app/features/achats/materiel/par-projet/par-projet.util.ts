import { PersonneMateriel, PieceParProjet, StockParProjet } from '../../../../core/models/achats/materiel.model';

/** One person (or the project's stock) with what they hold. */
export interface Detenteur {
  key: string;
  name: string;
  role: string | null;
  initials: string;
  /** « Stock du projet » — nobody holds it. */
  stock: boolean;
  pieces: PieceParProjet[];
  stocks: StockParProjet[];
}

/** A block of the screen: a site (« Par site ») or a holder (« Par détenteur »). */
export interface Groupe {
  key: string;
  titre: string;
  region: string | null;
  pieces: number;
  detenteurs: number;
  lignes: Detenteur[];
}

export type Mode = 'site' | 'detenteur';

export interface Filtres {
  search: string;
  /** A site id as a string, `none` for « no site recorded », or empty for all. */
  site: string;
  etat: '' | 'bon' | 'moyen' | 'mauvais';
}

export const SANS_SITE = 'none';

export function initialesDe(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

const norm = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function siteKey(piece: PieceParProjet): string {
  return piece.site ? String(piece.site.id) : SANS_SITE;
}

/** The pieces that pass the filters (code, name or holder for the search; site; state). */
export function filtrerPieces(pieces: PieceParProjet[], f: Filtres): PieceParProjet[] {
  const q = norm(f.search.trim());
  return pieces.filter((p) => {
    if (f.site && siteKey(p) !== f.site) return false;
    if (f.etat && p.etat !== f.etat) return false;
    if (!q) return true;
    return [p.code, p.libelle, p.detenteur?.name ?? 'stock du projet', p.site?.nom ?? ''].some((t) => norm(t).includes(q));
  });
}

/** The consumables that pass the search (they have no site and no state: they only follow the search and the « no site » choice). */
export function filtrerStocks(stocks: StockParProjet[], f: Filtres): StockParProjet[] {
  if (f.etat || (f.site && f.site !== SANS_SITE)) return [];
  const q = norm(f.search.trim());
  return stocks.filter((s) => !q || [s.libelle, s.detenteur?.name ?? 'stock du projet'].some((t) => norm(t).includes(q)));
}

function personne(p: PersonneMateriel | null): { key: string; name: string; role: string | null; stock: boolean } {
  return p ? { key: `u${p.id}`, name: p.name, role: p.role, stock: false } : { key: 'stock', name: 'Stock du projet', role: null, stock: true };
}

/** Holders in display order: people by name, the project's stock last. */
function ranger(lignes: Detenteur[]): Detenteur[] {
  return [...lignes].sort((a, b) => Number(a.stock) - Number(b.stock) || a.name.localeCompare(b.name, 'fr'));
}

function lignes(pieces: PieceParProjet[], stocks: StockParProjet[]): Detenteur[] {
  const map = new Map<string, Detenteur>();
  const get = (p: PersonneMateriel | null): Detenteur => {
    const base = personne(p);
    let line = map.get(base.key);
    if (!line) {
      line = { ...base, initials: base.stock ? 'ST' : initialesDe(base.name), pieces: [], stocks: [] };
      map.set(base.key, line);
    }
    return line;
  };
  pieces.forEach((p) => get(p.detenteur).pieces.push(p));
  stocks.forEach((s) => get(s.detenteur).stocks.push(s));
  return ranger([...map.values()]);
}

/**
 * « Par site »: one block per site, the holders inside. A consumable has no site: it follows its holder into the first site where that
 * holder has pieces; the ones whose holder has no piece (or the project's own stock) close the list in a « Consommables » block.
 */
export function grouperParSite(pieces: PieceParProjet[], stocks: StockParProjet[]): Groupe[] {
  const sites = new Map<string, { titre: string; region: string | null; pieces: PieceParProjet[]; stocks: StockParProjet[] }>();
  for (const p of pieces) {
    const key = siteKey(p);
    if (!sites.has(key)) sites.set(key, { titre: p.site?.nom ?? 'Site non précisé', region: p.site?.region ? `Région de ${p.site.region}` : null, pieces: [], stocks: [] });
    sites.get(key)!.pieces.push(p);
  }
  const reste: StockParProjet[] = [];
  for (const s of stocks) {
    const host = s.detenteur ? [...sites.entries()].sort(([ka], [kb]) => Number(ka === SANS_SITE) - Number(kb === SANS_SITE)).map(([, site]) => site).find((site) => site.pieces.some((p) => p.detenteur?.id === s.detenteur!.id)) : undefined;
    if (host) host.stocks.push(s);
    else reste.push(s);
  }
  const groupes: Groupe[] = [...sites.entries()]
    .sort(([ka, a], [kb, b]) => Number(ka === SANS_SITE) - Number(kb === SANS_SITE) || a.titre.localeCompare(b.titre, 'fr'))
    .map(([key, site]) => {
      const l = lignes(site.pieces, site.stocks);
      return { key, titre: site.titre, region: site.region, pieces: site.pieces.length, detenteurs: l.filter((x) => !x.stock).length, lignes: l };
    });
  if (reste.length > 0) {
    const l = lignes([], reste);
    groupes.push({ key: 'consommables', titre: 'Consommables', region: 'Sans site précisé', pieces: 0, detenteurs: l.filter((x) => !x.stock).length, lignes: l });
  }
  return groupes;
}

/** « Par détenteur »: one block per person (or the project's stock), with their pieces and consumables. */
export function grouperParDetenteur(pieces: PieceParProjet[], stocks: StockParProjet[]): Groupe[] {
  return lignes(pieces, stocks).map((l) => ({
    key: l.key,
    titre: l.name,
    region: l.role,
    pieces: l.pieces.length,
    detenteurs: l.stock ? 0 : 1,
    lignes: [l],
  }));
}

/**
 * One scale for every compact amount of the module (DC-32): « 12,4 M » from a million, « 885 k » from ten thousand, the plain
 * number below. Side by side, « 19,6 M » and « 884 500 » read as two different scales; the exact figure stays on the request.
 */
export function montantCourt(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')} M`;
  if (abs >= 10_000) return `${sign}${new Intl.NumberFormat('fr-FR').format(Math.round(abs / 1_000))} k`;
  return `${sign}${new Intl.NumberFormat('fr-FR').format(Math.round(abs))}`;
}
