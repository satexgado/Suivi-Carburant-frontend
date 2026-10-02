import { DsBadgeVariant } from '../../design-system/ui/ds-badge/ds-badge.component';

/** The verb half of every action slug currently written by ActivityLog::record() (backend) — see the grep-confirmed
 * full list across AuthController/ClientController/VehicleController/DossierController/DossierWorkflowController/
 * DossierDocumentController/PortalDossierController/DocumentTypeController/ProcessTemplateController/Admin\*. */
const VERB_LABELS: Record<string, string> = {
  created: 'Créé',
  updated: 'Modifié',
  deleted: 'Supprimé',
  'status-changed': 'Statut modifié',
  'role-changed': 'Rôle modifié',
  login: 'Connexion',
  logout: 'Déconnexion',
  'profile-updated': 'Profil mis à jour',
  advanced: 'Étape avancée',
  'self-assigned': 'Auto-assigné',
  reassigned: 'Réassigné',
  cancelled: 'Annulé',
  uploaded: 'Déposé',
  validated: 'Validé',
  'uploaded-by-client': 'Déposé par le client',
  'template-downloaded': 'Modèle téléchargé',
  analyzed: 'Analyse générée',
  restored: 'Restauré',
  'linked-to-client': 'Lié à un client',
  requested: 'Demandé',
  'cancelled-by-client': 'Annulé par le client',
  'invoice-downloaded': 'Facture téléchargée',
  attached: 'Joint',
  detached: 'Détaché',
  'prix-confirmed': 'Prix confirmé',
  renamed: 'Renommé',
  'attached-by-client': 'Joint par le client',
  'history-exported-by-client': 'Historique exporté par le client',
  'created-by-client': 'Créé par le client',
  'document-attached': 'Document attaché',
  rejected: 'Rejeté',
  exported: 'Exporté',
  committed: 'Import lancé',
  // Written by DemandeCarburantController — these three used to show their raw slug
  // ("vehicle linked") next to French labels (audit B-19).
  'vehicle-linked': 'Véhicule lié',
  'chauffeur-linked': 'Chauffeur lié',
  'prix-litre-updated': 'Prix du litre modifié',
};

export function actionLabel(action: string): string {
  const verb = action.split(':')[1] ?? action;
  return VERB_LABELS[verb] ?? verb.replace(/-/g, ' ');
}

export function actionVariant(action: string): DsBadgeVariant {
  if (action.endsWith(':created')) return 'success';
  if (action.endsWith(':deleted')) return 'danger';
  if (action.includes('login')) return 'info';
  return 'neutral';
}
