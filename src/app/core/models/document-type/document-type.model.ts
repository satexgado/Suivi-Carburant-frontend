export interface DocumentType {
  id: number;
  code: string;
  label: string;
  description?: string;
  obligatoire: boolean;
  extensionsAutorisees: string[];
  tailleMaxMo: number;
  actif: boolean;
  /** Type "par défaut" — code/libellé figés, voir DocumentTypeController::update(). */
  verrouille: boolean;
  createdAt: string;
  updatedAt: string;
}
