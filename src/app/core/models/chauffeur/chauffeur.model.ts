export interface Chauffeur {
  id: number;
  nom: string;
  telephone?: string;
  siteId?: number;
  actif: boolean;
  createdAt: string;
  updatedAt: string;
  /** Present only when eager-loaded (list/detail view) — see ChauffeurResource. */
  site?: { id: number; nom: string; region?: string | null };
  demandesCarburantCount?: number;
  /** Table view only (`with_usage`) — same three columns as the vehicles table. */
  derniereDemandeDate?: string | null;
  consommationMoyenne?: number | null;
  anomalies30j?: number;
}
