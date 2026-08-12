export interface Chauffeur {
  id: number;
  nom: string;
  telephone?: string;
  siteId?: number;
  actif: boolean;
  createdAt: string;
  updatedAt: string;
  /** Present only when eager-loaded (list/detail view) — see ChauffeurResource. */
  site?: { id: number; nom: string };
  demandesCarburantCount?: number;
}
