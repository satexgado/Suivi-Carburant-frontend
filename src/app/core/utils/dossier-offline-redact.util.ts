import { Dossier } from '../models/dossier/dossier.model';

/** Money-related keys stripped from every Dossier-shaped object before it enters OfflineReadCacheService — see redactDossierFinancials(). */
type DossierMoneyKeys = 'prix' | 'totalPaye' | 'resteDue' | 'statutFinancier' | 'montantBase' | 'tarifSpecifique' | 'paiements';

/**
 * Bloc 3 PWA — the shape persisted for offline dossier consultation (list rows and
 * detail alike). Deliberately a TYPE-LEVEL omission (not just fields left undefined):
 * `Dossier` declares `totalPaye`/`resteDue`/`statutFinancier` as non-optional, so
 * leaving them present-but-fake (e.g. `resteDue: 0`) could read as "fully paid" when
 * we simply never stored a real value — exactly the misleading-stale-money risk this
 * whole feature must avoid. Omitting the keys entirely makes that mistake a compile
 * error instead: nothing downstream can read `.prix` off this type without first
 * checking `isOfflineDossierDetail()`. Applied to list rows too, even though the list
 * template never renders these fields — the API response carries them regardless, and
 * "jamais mis en cache" means never persisted, not just never displayed.
 */
export type OfflineDossier<T extends Dossier = Dossier> = Omit<T, DossierMoneyKeys>;

/** Strips every money-related field before a dossier (or a dossier-row subtype) is written to OfflineReadCacheService. */
export function redactDossierFinancials<T extends Dossier>(dossier: T): OfflineDossier<T> {
  const { prix, totalPaye, resteDue, statutFinancier, montantBase, tarifSpecifique, paiements, ...safe } = dossier;
  return safe as OfflineDossier<T>;
}

/** True for a redacted offline snapshot — false for a live, fully-loaded Dossier. */
export function isOfflineDossierDetail(dossier: Dossier | OfflineDossier): dossier is OfflineDossier {
  return !('statutFinancier' in dossier);
}
