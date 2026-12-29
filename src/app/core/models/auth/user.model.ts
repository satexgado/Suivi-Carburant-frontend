import { UserRole } from './user-role.enum';
import { DemandeMaterielSavedView } from '../achats/demande-materiel.model';
import { HistoriqueSavedView } from '../ravitaillement/demande-carburant.model';
import { SavedExportTemplate } from '../ravitaillement/export-ravitaillement.model';

export interface User {
  id: number;
  name: string;
  email: string;
  username: string;
  telephone: string | null;
  role: UserRole;
  /** Resolved server-side from the dynamic-RBAC role's permission set (or every Permission value, if isFullAccess). */
  permissions: string[];
  /** True only for a role with is_full_access — the sole gate for the admin module. */
  isFullAccess: boolean;
  /** True when the person leads at least one team (shows « Matériel par équipe » in the menu). */
  dirigeEquipe?: boolean;
  /** The role as the administrator named it (« Mon profil »). */
  roleLabel?: string;
  /** The teams the person leads or belongs to, names only. */
  equipes?: { nom: string; chef: string | null; estChef: boolean }[];
  /** ISO timestamp, null until the user finishes or skips the onboarding tour (see OnboardingService). */
  onboardingCompletedAt: string | null;
  /** Per-user dashboard widget layout (see WorkspaceProfileService). Null until the user customizes it at least once. */
  workspacePreferences: {
    dashboardLayout: { widgets?: string[] | null; sectionOrder?: string[] | null } | null;
    homeRoute?: string | null;
    /** User-created Historique filter/sort presets (plan Vague 2, T3). */
    historiqueSavedViews?: HistoriqueSavedView[] | null;
    /** Saved views of « Demandes de matériel ». */
    achatsDemandesSavedViews?: DemandeMaterielSavedView[] | null;
    /** « Mes modèles » of the Export ravitaillement page. */
    ravitaillementExportTemplates?: SavedExportTemplate[] | null;
    /** Vehicles list layout (audit v2, T8) — null/absent means the default grid. */
    vehiclesViewMode?: 'grid' | 'table' | null;
    chauffeursViewMode?: 'grid' | 'table' | null;
    /** Administration › Équipes layout — null/absent means the board (« tableau »). */
    equipesViewMode?: 'simple' | 'tableau' | 'liste' | null;
    /** Validation screen layout — null/absent means the default « simple » view. */
    validationViewMode?: 'simple' | 'dossier' | 'tableau' | 'analyse' | null;
    /** Sidebar sections the user folded (keys of NavSection) — remembered per user. */
    sidebarCollapsedSections?: string[] | null;
  } | null;
}
