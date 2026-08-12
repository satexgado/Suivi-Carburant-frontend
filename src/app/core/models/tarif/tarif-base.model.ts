export interface TarifBase {
  id: number;
  processTemplateId: number;
  processTemplateLabel?: string;
  montant: number;
  dateEffet: string;
  isCurrent: boolean;
  createdAt: string;
}

export interface TarifBasePayload {
  processTemplateId: number;
  montant: number;
  dateEffet: string;
}
