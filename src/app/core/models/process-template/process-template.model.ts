export enum DossierType {
  CarteGrise = 'carte_grise',
  Immatriculation = 'immatriculation',
  ChangementTitulaire = 'changement_titulaire',
  VehiculeImporte = 'vehicule_importe',
}

export interface ProcessStep {
  ordre: number;
  code: string;
  label: string;
  description?: string;
  delaiJours?: number;
}

export interface TemplateDocumentRequirement {
  documentTypeId: number;
  obligatoire: boolean;
  etapeCode?: string;
  /** Present only when the caller eager-loads documentType server-side (portal preview). */
  documentTypeLabel?: string;
}

export interface ProcessTemplate {
  id: number;
  code: string;
  label: string;
  dossierType: DossierType;
  actif: boolean;
  etapes: ProcessStep[];
  documentsRequis: TemplateDocumentRequirement[];
  /** Only present on list responses (index() eager-counts it) — total dossiers ever created for this template. */
  dossiersCount?: number;
  createdAt: string;
  updatedAt: string;
}
