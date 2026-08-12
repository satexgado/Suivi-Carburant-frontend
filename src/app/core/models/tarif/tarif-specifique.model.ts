export interface TarifSpecifique {
  id: number;
  clientId: number;
  clientDisplayName?: string;
  processTemplateId: number;
  processTemplateLabel?: string;
  montant: number;
  dateEffet: string;
  isCurrent: boolean;
  createdAt: string;
}

export interface TarifSpecifiquePayload {
  clientId: number;
  processTemplateId: number;
  montant: number;
  dateEffet: string;
}
