export interface Paiement {
  id: number;
  dossierId: number;
  montant: number;
  datePaiement: string;
  note?: string;
  createdAt: string;
}

export interface PaiementPayload {
  montant: number;
  datePaiement: string;
  note?: string | null;
}
