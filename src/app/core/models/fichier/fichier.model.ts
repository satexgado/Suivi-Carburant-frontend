import { BaseFilter } from '../common/base-filter.model';

/** Where a file is used — a demande de ravitaillement's "photo du compteur" or "photo de la facture". */
export interface FichierUsage {
  demandeCarburantId: number;
  matricule: string;
  date?: string;
  role: 'photo_compteur' | 'photo_facture' | 'document';
}

/** A file library entry, deduped globally by content hash (see App\Actions\Fichiers\StoreFileAction server-side). */
export interface Fichier {
  id: number;
  nomOriginal: string;
  mimeType: string;
  taille: number;
  createdAt: string;
  usagesCount: number;
  /** Present on the detail view (FichierController::show) — absent on the list, which only needs the count badge. */
  usages?: FichierUsage[];
}

export interface FichierFilter extends BaseFilter {
  mime_family?: 'image' | 'pdf' | 'autre';
  /** Zero usages across every attachment relation — backs the "Fichiers orphelins à nettoyer" dashboard widget. */
  orphelins?: boolean;
}
