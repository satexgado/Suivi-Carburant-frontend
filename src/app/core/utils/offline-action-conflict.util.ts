import { Dossier, DocumentStatus } from '../models/dossier/dossier.model';
import { QueuedAction } from '../models/offline/queued-action.model';

export type ConflictDecision = { outcome: 'success'; callApi: boolean } | { outcome: 'conflict'; message: string };

/**
 * Bloc 4 PWA — pure conflict-detection logic, deliberately kept free of any
 * IndexedDB/HTTP/Angular-DI concern (unlike OfflineActionQueueService, which
 * owns those) so it can be unit-tested directly, without a DOM or IndexedDB
 * environment. Given a queued action and the dossier's current (freshly
 * re-fetched) server state, decides whether replaying is safe, already
 * achieved (`callApi: false` — the intended end state is already reached, no
 * network call needed), or must be dropped as a conflict because the server
 * state has moved on since the action was queued.
 */
export function decideReplay(action: QueuedAction, dossier: Dossier): ConflictDecision {
  switch (action.type) {
    case 'assignToMe': {
      if (dossier.assigneeId === action.payload.assigneeId) {
        return { outcome: 'success', callApi: false };
      }
      if (dossier.assigneeId != null) {
        return {
          outcome: 'conflict',
          message: `Dossier ${dossier.reference} : déjà assigné à quelqu'un d'autre entre-temps — votre auto-assignation a été annulée.`,
        };
      }
      return { outcome: 'success', callApi: true };
    }
    case 'validateDocument': {
      const doc = dossier.documents.find((d) => d.id === action.payload.documentId);
      if (!doc) {
        return { outcome: 'conflict', message: `Dossier ${dossier.reference} : la pièce visée n'existe plus — action annulée.` };
      }
      if (doc.statut !== DocumentStatus.EnAttente) {
        return {
          outcome: 'conflict',
          message: `Dossier ${dossier.reference} : cette pièce a déjà été traitée entre-temps — votre action a été annulée.`,
        };
      }
      return { outcome: 'success', callApi: true };
    }
    case 'detachDocument': {
      const doc = dossier.documents.find((d) => d.id === action.payload.documentId);
      if (!doc || !doc.fichierId) {
        return { outcome: 'success', callApi: false }; // already detached — intended end state already reached
      }
      return { outcome: 'success', callApi: true };
    }
    case 'attachDocument': {
      const doc = dossier.documents.find((d) => d.id === action.payload.documentId);
      if (!doc) {
        return { outcome: 'conflict', message: `Dossier ${dossier.reference} : la pièce visée n'existe plus — action annulée.` };
      }
      if (doc.fichierId === action.payload.fichierId) {
        return { outcome: 'success', callApi: false }; // already attached
      }
      if (doc.fichierId) {
        return {
          outcome: 'conflict',
          message: `Dossier ${dossier.reference} : cette pièce a déjà reçu un autre fichier entre-temps — votre action a été annulée.`,
        };
      }
      return { outcome: 'success', callApi: true };
    }
  }
}
