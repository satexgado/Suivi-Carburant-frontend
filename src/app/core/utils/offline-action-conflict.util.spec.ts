import { decideReplay } from './offline-action-conflict.util';
import { Dossier, DossierStatus, DocumentStatus, FinancialStatus } from '../models/dossier/dossier.model';
import { QueuedAction } from '../models/offline/queued-action.model';

function makeDossier(overrides: Partial<Dossier> = {}): Dossier {
  return {
    id: 42,
    reference: 'DOS-00042',
    clientId: 1,
    vehicleId: 2,
    processTemplateId: 3,
    statut: DossierStatus.EnCours,
    etapeCourante: 'validation',
    dateCreation: '2026-01-01',
    documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.EnAttente }],
    historique: [],
    prix: null,
    totalPaye: 0,
    resteDue: 0,
    statutFinancier: FinancialStatus.Impaye,
    ...overrides,
  };
}

function makeAction(overrides: Partial<QueuedAction> = {}): QueuedAction {
  return {
    id: 'a1',
    type: 'assignToMe',
    dossierId: 42,
    createdAt: Date.now(),
    payload: {},
    ...overrides,
  };
}

describe('decideReplay — assignToMe', () => {
  it('proceeds when the dossier is still unassigned', () => {
    const action = makeAction({ type: 'assignToMe', payload: { assigneeId: 7 } });
    const result = decideReplay(action, makeDossier({ assigneeId: undefined }));
    expect(result).toEqual({ outcome: 'success', callApi: true });
  });

  it('is a no-op (already achieved) when already assigned to the same user', () => {
    const action = makeAction({ type: 'assignToMe', payload: { assigneeId: 7 } });
    const result = decideReplay(action, makeDossier({ assigneeId: 7 }));
    expect(result).toEqual({ outcome: 'success', callApi: false });
  });

  it('conflicts when someone else was assigned in the meantime', () => {
    const action = makeAction({ type: 'assignToMe', payload: { assigneeId: 7 } });
    const result = decideReplay(action, makeDossier({ assigneeId: 99 }));
    expect(result.outcome).toBe('conflict');
    if (result.outcome === 'conflict') {
      expect(result.message).toContain('déjà assigné');
    }
  });
});

describe('decideReplay — validateDocument', () => {
  it('proceeds when the document is still pending', () => {
    const action = makeAction({ type: 'validateDocument', payload: { documentId: 10, statut: DocumentStatus.Valide } });
    const dossier = makeDossier({ documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.EnAttente }] });
    expect(decideReplay(action, dossier)).toEqual({ outcome: 'success', callApi: true });
  });

  it('conflicts when the document was already validated by someone else', () => {
    const action = makeAction({ type: 'validateDocument', payload: { documentId: 10, statut: DocumentStatus.Valide } });
    const dossier = makeDossier({ documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.Valide }] });
    const result = decideReplay(action, dossier);
    expect(result.outcome).toBe('conflict');
  });

  it('conflicts when the targeted document no longer exists', () => {
    const action = makeAction({ type: 'validateDocument', payload: { documentId: 999, statut: DocumentStatus.Valide } });
    const result = decideReplay(action, makeDossier());
    expect(result.outcome).toBe('conflict');
  });
});

describe('decideReplay — detachDocument', () => {
  it('proceeds when the file is still attached', () => {
    const action = makeAction({ type: 'detachDocument', payload: { documentId: 10 } });
    const dossier = makeDossier({ documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.Valide, fichierId: 5 }] });
    expect(decideReplay(action, dossier)).toEqual({ outcome: 'success', callApi: true });
  });

  it('is a no-op when the file was already detached (intended end state already reached)', () => {
    const action = makeAction({ type: 'detachDocument', payload: { documentId: 10 } });
    const dossier = makeDossier({ documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.Manquant, fichierId: null }] });
    expect(decideReplay(action, dossier)).toEqual({ outcome: 'success', callApi: false });
  });
});

describe('decideReplay — attachDocument', () => {
  it('proceeds when the slot is still empty', () => {
    const action = makeAction({ type: 'attachDocument', payload: { documentId: 10, fichierId: 5 } });
    const dossier = makeDossier({ documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.Manquant, fichierId: null }] });
    expect(decideReplay(action, dossier)).toEqual({ outcome: 'success', callApi: true });
  });

  it('is a no-op when the same file is already attached', () => {
    const action = makeAction({ type: 'attachDocument', payload: { documentId: 10, fichierId: 5 } });
    const dossier = makeDossier({ documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.Valide, fichierId: 5 }] });
    expect(decideReplay(action, dossier)).toEqual({ outcome: 'success', callApi: false });
  });

  it('conflicts when a different file was attached in the meantime', () => {
    const action = makeAction({ type: 'attachDocument', payload: { documentId: 10, fichierId: 5 } });
    const dossier = makeDossier({ documents: [{ id: 10, dossierId: 42, documentTypeId: 1, statut: DocumentStatus.Valide, fichierId: 999 }] });
    const result = decideReplay(action, dossier);
    expect(result.outcome).toBe('conflict');
  });
});
