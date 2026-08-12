import { Dossier, DossierStatus } from '../../core/models/dossier/dossier.model';
import { ProcessStep } from '../../core/models/process-template/process-template.model';

const TERMINAL_STATUSES: string[] = [DossierStatus.Finalise, DossierStatus.Annule, DossierStatus.Rejete];

/** DossierResource embeds the template's raw snake_case etapes (delai_jours), unlike
 * /portal/process-templates which camelCases them — read both to stay shape-proof. */
const stepDelaiJours = (step: ProcessStep): number =>
  step.delaiJours ?? (step as ProcessStep & { delai_jours?: number }).delai_jours ?? 0;

/**
 * Widget "Estimation du délai restant" — prefers the real average duration of finalized
 * dossiers of the same démarche (minus the days already elapsed), falls back to the
 * template's declared remaining delai_jours when no history exists yet. Null for
 * terminal statuses or when there is nothing to estimate from.
 */
export function estimateRemainingDays(dossier: Dossier, avgDays: number | undefined): number | null {
  if (TERMINAL_STATUSES.includes(dossier.statut)) {
    return null;
  }

  if (avgDays !== undefined) {
    const daysSinceCreation = (Date.now() - new Date(dossier.dateCreation).getTime()) / 86_400_000;
    return Math.max(1, Math.round(avgDays - daysSinceCreation));
  }

  const steps = dossier.processTemplate?.etapes ?? [];
  const stepIndex = Math.max(0, steps.findIndex((s) => s.code === dossier.etapeCourante));
  const remaining = steps.slice(stepIndex).reduce((sum, step) => sum + stepDelaiJours(step), 0);
  return remaining > 0 ? remaining : null;
}
