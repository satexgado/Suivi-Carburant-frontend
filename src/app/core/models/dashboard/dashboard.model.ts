import { Dossier, DossierStatus } from '../dossier/dossier.model';

export interface DossierStatusCount {
  status: DossierStatus;
  count: number;
}

export type TodaysActionType = 'dossier-bloque' | 'tarif-a-revoir' | 'document-manquant';

export interface TodaysAction {
  type: TodaysActionType;
  label: string;
  meta: string;
  route: (string | number)[];
}

export interface AgentWorkload {
  agentId: number;
  agentName: string;
  count: number;
}

/** Aggregate figures shown on the dashboard overview. */
export interface DashboardSummary {
  /** True for the 'agent' role — dossier figures below are scoped to this user's assigned dossiers, not organization-wide. */
  isPersonalView: boolean;
  totalDossiers: number;
  /** Dossiers not in a final state (finalisé/annulé) — same definition as the `/dossiers` list's `status=active` filter. */
  activeDossiers: number;
  /** % change in dossiers created this month vs. last month. Null when there's no prior-month data to compare against. */
  dossiersTrendPercent: number | null;
  totalClients: number;
  newClientsThisMonth: number;
  totalVehicles: number;
  dossiersByStatus: DossierStatusCount[];
  /** Oldest dossiers currently awaiting a client or admin action, for the "priority" queue. */
  priorityDossiers: Dossier[];
  /** Getting-started checklist signals (GettingStartedChecklistComponent) — data-driven, no manual checkbox state. */
  /** Scoped to the current user (created_by) — never another admin's — so a fresh admin sees their own progress, not the organization's. */
  hasCreatedClient: boolean;
  hasCreatedVehicle: boolean;
  hasCreatedDossier: boolean;
  /** Deliberately organization-wide, not per-user — shared setup state, not a personal action (see DashboardController::summary()). */
  hasDocumentType: boolean;
  /** Scoped to the current user (actor_id) — never another admin's. */
  hasDownloadedTemplate: boolean;
  hasUsedStatistics: boolean;
  /** Deliberately organization-wide, not per-user — same reasoning as hasDocumentType. */
  hasTarifBase: boolean;
  /** "À traiter aujourd'hui" widget — blocked dossiers, stale client rates, missing documents, merged and capped at 5 each. */
  todaysActions: TodaysAction[];
  /** "Charge par agent" widget — null unless the current user has full access. */
  agentWorkload: AgentWorkload[] | null;
  /** "Marge ce mois-ci" widget fields — null unless the current user has DossiersRead (same gate as DossierResource's own staff fields). */
  chiffreAffairesThisMonth: number | null;
  depensesThisMonth: number | null;
  margeThisMonth: number | null;
}
