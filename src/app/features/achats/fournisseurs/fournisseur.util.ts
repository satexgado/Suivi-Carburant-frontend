import { DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { CommandeFournisseur, LivraisonCommande } from './fournisseurs.service';

/** « +3,1 % » ; a gap of nothing is written « 0 % ». */
export function ecartLabel(ecart: number): string {
  if (ecart === 0) return '0 %';
  const signe = ecart > 0 ? '+' : '−';
  return `${signe}${Math.abs(ecart).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

/** Under 1 % either way is noise; over 10 % is what deserves a look. */
export function ecartVariant(ecart: number): DsBadgeVariant {
  if (ecart > 10) return 'danger';
  if (ecart >= 1) return 'warning';
  return ecart <= -1 ? 'success' : 'neutral';
}

/** « 16 déc. », with the year when it is not this one or when `annee` asks for it. */
export function jour(date: string, annee = false): string {
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(annee || d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}

/** « Casque ×8, Gants ×12 » : an order told by what was in it. */
export function resume(c: CommandeFournisseur): string {
  return c.lignes.map((l) => `${l.libelle} ×${l.quantite}`).join(', ');
}

export function livraisonLabel(l: LivraisonCommande): string {
  switch (l.etat) {
    case 'livree':
      return l.jours != null ? `Livré en ${l.jours} j` : 'Livré';
    case 'partielle':
      return l.jours != null ? `Partielle · ${l.jours} j` : 'Partielle';
    case 'non_livree':
      return 'Non livré';
    default:
      return l.attendueLe ? `Attendue le ${jour(l.attendueLe)}` : 'Attendue';
  }
}

export function livraisonVariant(l: LivraisonCommande): DsBadgeVariant {
  return ({ livree: 'success', partielle: 'warning', attendue: 'info', non_livree: 'neutral' } as const)[l.etat];
}
