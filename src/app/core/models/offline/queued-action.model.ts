import { DocumentStatus } from '../dossier/dossier.model';

/**
 * Bloc 4 PWA — the 5 write actions confirmed safe to queue offline (see the
 * proposal validated before implementation): each is either reversible, a
 * link operation on data that already exists, or a self-assignment — never
 * money, never a create, never a new file upload, never a workflow
 * transition gated by server-side business rules that could be stale.
 */
export type QueuedActionType = 'validateDocument' | 'detachDocument' | 'attachDocument' | 'assignToMe';

export interface QueuedActionPayload {
  documentId?: number;
  statut?: DocumentStatus.Valide | DocumentStatus.Rejete;
  commentaire?: string;
  dateExpiration?: string;
  fichierId?: number;
  assigneeId?: number;
}

export interface QueuedAction {
  id: string;
  type: QueuedActionType;
  dossierId: number;
  createdAt: number;
  payload: QueuedActionPayload;
}
