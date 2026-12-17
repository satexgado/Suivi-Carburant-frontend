/** Router navigation state every entry point of the demande detail page passes (`router.navigate(…, { state })`). */
export interface DemandeNavState {
  /** Where the user comes from — also drives the "Retour" target and the breadcrumb. */
  from?: string;
  /** Breadcrumb label of the origin's view/tab ("Anomalies du mois"). */
  label?: string;
  /** The origin list's filters + sort (no paging) — replayed to get the ordered ids of the whole list. */
  query?: Record<string, string | number | boolean | undefined>;
  vehicleId?: number;
  chauffeurId?: number;
  /** Set by the Saisie right after it created this demande: the page offers « Saisir une autre demande ». */
  justCreated?: boolean;
}
