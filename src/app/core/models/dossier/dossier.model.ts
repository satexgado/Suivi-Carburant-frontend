import { BaseFilter } from '../common/base-filter.model';
import { Paiement } from '../paiement/paiement.model';
import { Depense } from '../depense/depense.model';

export enum FinancialStatus {
  Paye = 'paye',
  PartiellementPaye = 'partiellement_paye',
  Impaye = 'impaye',
}

export enum DossierStatus {
  Brouillon = 'brouillon',
  EnCours = 'en_cours',
  EnAttenteClient = 'en_attente_client',
  EnAttenteAdmin = 'en_attente_admin',
  Finalise = 'finalise',
  Annule = 'annule',
  Rejete = 'rejete',
}

export enum DocumentStatus {
  Manquant = 'manquant',
  EnAttente = 'en_attente',
  Valide = 'valide',
  Rejete = 'rejete',
}

export interface DossierDocument {
  id: number;
  dossierId: number;
  documentTypeId: number;
  /** Present only when documents.documentType is eager-loaded server-side (portal endpoints). */
  documentTypeLabel?: string;
  /** Library file backing this slot — null once fichier_id is set is never sent; absent/null means no file yet or a legacy row not yet backfilled. */
  fichierId?: number | null;
  fichierUrl?: string;
  /** Reference of the oldest OTHER dossier already using the same fichier — null on first use (see DocumentPayload::reutiliseDepuis server-side). */
  reutiliseDepuis?: string | null;
  statut: DocumentStatus;
  commentaire?: string;
  uploadedAt?: string;
  /** Validity end date of the underlying document, set by staff at validation — null until then. */
  dateExpiration?: string | null;
  /** Frozen at dossier creation from the template's requirement (see CreateDossierAction) —
   * never re-derived from the live ProcessTemplateDocumentRequirement afterward. */
  obligatoire: boolean;
  etapeCode?: string | null;
}

export interface DossierEvent {
  id: number;
  type: string;
  libelle: string;
  auteur: string;
  /** Null for client-portal-triggered events, or events created before this field existed. */
  auteurId?: number | null;
  createdAt: string;
}

export interface DossierVehicleSummary {
  id: number;
  marque: string;
  modele: string;
  immatriculation?: string;
  /** Only present for a genuine third-party titulaire — never the vehicle's own managing client. */
  titulaire?: { id: number; displayName: string };
}

export interface DossierProcessTemplateSummary {
  id: number;
  label: string;
  /** Frozen at the dossier's own creation time (etapes_snapshot) — never the template's
   * current, possibly-edited shape. See DossierResource::toArray()'s processTemplate block. */
  etapes: { code: string; label: string; ordre: number; delaiJours?: number }[];
}

export interface DossierClientSummary {
  id: number;
  displayName: string;
}

export interface DossierTarifSpecifiqueSummary {
  id: number;
  montant: number;
  dateEffet: string;
}

export interface DossierAssigneeSummary {
  id: number;
  name: string;
}

export interface Dossier {
  id: number;
  reference: string;
  clientId: number;
  vehicleId: number;
  processTemplateId: number;
  statut: DossierStatus;
  etapeCourante: string;
  assigneeId?: number;
  dateCreation: string;
  /** Concurrent-edit detection (dossier-detail polling + optimistic-lock writes) — see DossierResource. */
  updatedAt: string;
  dateCloture?: string;
  documents: DossierDocument[];
  historique: DossierEvent[];
  /** Present only when eager-loaded server-side (portal endpoints, reporting module's priority-dossiers — the `client` role can't resolve these itself). */
  client?: DossierClientSummary;
  vehicle?: DossierVehicleSummary;
  processTemplate?: DossierProcessTemplateSummary;
  /** Present only when eager-loaded server-side (dossier detail) — resolves assigneeId to a display name. */
  assignee?: DossierAssigneeSummary;
  /** Frozen at creation — never recomputed even if the source tariff changes afterward. Visible to the client portal too. */
  prix: number | null;
  totalPaye: number;
  resteDue: number;
  statutFinancier: FinancialStatus;
  /** Staff-only (DossiersRead) — always absent for the client-portal role, see DossierResource. */
  montantBase?: number | null;
  tarifSpecifique?: DossierTarifSpecifiqueSummary | null;
  paiements?: Paiement[];
  /** Staff-only (DossiersRead) — always absent for the client-portal role, see DossierResource §3.6. */
  totalFrais?: number;
  marge?: number | null;
  depenses?: Depense[];
}

export interface DossierFilter extends BaseFilter {
  status?: DossierStatus | 'active' | 'completed';
  /** snake_case to match query-param convention (see VehicleFilter.client_id) — DossierController reads $request->query('client_id') etc. */
  client_id?: number;
  vehicle_id?: number;
  assignee_id?: number;
  titulaire_id?: number;
}
