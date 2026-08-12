import { Inject, Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Subject, firstValueFrom } from 'rxjs';
import { NetworkStatusService } from './network-status.service';
import { NotificationService } from './notification.service';
import { DossierService } from '../../features/dossiers/data/dossier.service';
import { DossierWorkflowService } from '../../features/dossiers/data/dossier-workflow.service';
import { QueuedAction, QueuedActionPayload, QueuedActionType } from '../models/offline/queued-action.model';
import { isNetworkFailure } from '../utils/http-network-failure.util';
import { decideReplay } from '../utils/offline-action-conflict.util';

const DB_NAME = 'autosuivi-offline-queue';
const DB_VERSION = 1;
const STORE_NAME = 'actions';

type ReplayOutcome = 'success' | 'conflict' | 'network-error';

/**
 * Bloc 4 PWA — queue for the 5 write actions confirmed safe to defer while
 * offline (validate/reject a document, detach/attach a library file,
 * self-assign a dossier). Persisted in IndexedDB (not just in memory, unlike
 * OfflineReadCacheService) since a queued action must survive a reload —
 * losing it would silently discard work the user believes is pending.
 *
 * Conflict handling: before replaying a queued action, the current dossier is
 * re-fetched and the specific document/dossier is checked against what the
 * action assumed. If the server-side state has since moved on (someone else
 * already validated the same document, assigned the dossier, etc.) the action
 * is dropped WITH a visible notification — never silently applied over
 * someone else's more recent change, and never silently discarded without
 * telling the user.
 */
@Injectable({ providedIn: 'root' })
export class OfflineActionQueueService {
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly notifications = inject(NotificationService);
  private readonly dossierService = inject(DossierService);
  private readonly workflowService = inject(DossierWorkflowService);

  private readonly isBrowser: boolean;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private syncing = false;

  private readonly _pending = signal<QueuedAction[]>([]);
  readonly pending = this._pending.asReadonly();
  readonly pendingCount = computed(() => this._pending().length);

  /** Emits the dossierId of an action that just synced successfully — dossier-detail listens to reload if it's the one on screen. */
  readonly syncCompleted$ = new Subject<{ dossierId: number }>();

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
    if (this.isBrowser) {
      this.loadFromDb();
      effect(() => {
        if (this.networkStatus.online()) {
          void this.sync();
        }
      });
    }
  }

  pendingForDossier(dossierId: number): QueuedAction[] {
    return this._pending().filter((a) => a.dossierId === dossierId);
  }

  /** True if a queued action already targets this exact document (avoids piling up duplicate actions on the same slot). */
  hasPendingForDocument(dossierId: number, documentId: number): boolean {
    return this._pending().some((a) => a.dossierId === dossierId && a.payload.documentId === documentId);
  }

  async enqueue(type: QueuedActionType, dossierId: number, payload: QueuedActionPayload): Promise<void> {
    const action: QueuedAction = { id: crypto.randomUUID(), type, dossierId, createdAt: Date.now(), payload };
    this._pending.update((list) => [...list, action]);
    await this.persist(action);
    this.notifications.info(
      `Action mise en file d'attente — sera synchronisée à la reconnexion (${this._pending().length} en attente).`
    );
  }

  private async sync(): Promise<void> {
    if (this.syncing || this._pending().length === 0) {
      return;
    }
    this.syncing = true;
    try {
      for (const action of [...this._pending()]) {
        if (!this.networkStatus.online()) {
          break;
        }
        const outcome = await this.replay(action);
        if (outcome === 'network-error') {
          break;
        }
        await this.removeFromDb(action.id);
        this._pending.update((list) => list.filter((a) => a.id !== action.id));
        if (outcome === 'success') {
          this.syncCompleted$.next({ dossierId: action.dossierId });
        }
      }
    } finally {
      this.syncing = false;
    }
  }

  private async replay(action: QueuedAction): Promise<ReplayOutcome> {
    let dossier;
    try {
      dossier = await firstValueFrom(this.dossierService.get(action.dossierId));
    } catch (err) {
      if (isNetworkFailure(err)) {
        return 'network-error';
      }
      // Dossier itself no longer reachable for a non-network reason (e.g. deleted) — drop, can't be retried meaningfully.
      this.notifications.error(`Une action en attente n'a pas pu être synchronisée (dossier #${action.dossierId} introuvable).`);
      return 'conflict';
    }

    const decision = decideReplay(action, dossier);
    if (decision.outcome === 'conflict') {
      this.notifications.error(decision.message);
      return 'conflict';
    }
    if (!decision.callApi) {
      return 'success'; // intended end state already reached — nothing to send
    }

    // Each branch's firstValueFrom() call stays independently typed here (rather than
    // routed through a shared helper returning a single Observable) — assign() resolves
    // to Observable<Dossier> while the other three resolve to Observable<DossierDocument>,
    // and a shared return type doesn't unify cleanly for firstValueFrom's inference.
    try {
      switch (action.type) {
        case 'assignToMe':
          await firstValueFrom(this.workflowService.assign(action.dossierId, action.payload.assigneeId!));
          break;
        case 'validateDocument':
          await firstValueFrom(
            this.workflowService.validateDocument(
              action.dossierId,
              action.payload.documentId!,
              action.payload.statut!,
              action.payload.commentaire,
              action.payload.dateExpiration
            )
          );
          break;
        case 'detachDocument':
          await firstValueFrom(this.workflowService.detachDocument(action.dossierId, action.payload.documentId!));
          break;
        case 'attachDocument':
          await firstValueFrom(this.workflowService.attachDocument(action.dossierId, action.payload.documentId!, action.payload.fichierId!));
          break;
      }
      return 'success';
    } catch (err) {
      if (isNetworkFailure(err)) {
        return 'network-error';
      }
      this.notifications.error(`Dossier ${dossier.reference} : une action en attente a échoué à la synchronisation.`);
      return 'conflict';
    }
  }

  private async loadFromDb(): Promise<void> {
    const db = await this.openDb();
    const actions = await new Promise<QueuedAction[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result as QueuedAction[]);
      req.onerror = () => reject(req.error);
    });
    this._pending.set(actions);
    if (actions.length > 0 && this.networkStatus.online()) {
      void this.sync();
    }
  }

  private async persist(action: QueuedAction): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(action);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async removeFromDb(id: string): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private openDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return this.dbPromise;
  }
}
