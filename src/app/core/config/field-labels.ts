/** Shared glossary for the 4 core fuel-request quantities (audit v2, C4) — the same
 * grandeur used to carry a different label on Saisie ("Kilométrage avant ravitaillement"),
 * Détail ("Kilométrage avant") and Validation ("Km au compteur"), and likewise for the fuel
 * volume ("Quantité"/"Volume (L)"/"Litres"). One constant per label so a rename stays a
 * one-line change. Units live in the displayed value (fcfa pipe, "km", "L"), not the label. */
export const FIELD_LABEL_KM_COMPTEUR = 'Km au compteur';
export const FIELD_LABEL_LITRES = 'Litres';
export const FIELD_LABEL_MONTANT = 'Montant';

export const FIELD_LABELS = {
  kmCompteur: FIELD_LABEL_KM_COMPTEUR,
  litres: FIELD_LABEL_LITRES,
  montant: FIELD_LABEL_MONTANT,
} as const;
