import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DemandeActionsService } from '../ravitaillement/data/demande-actions.service';
import { DemandeCarburantService } from '../ravitaillement/data/demande-carburant.service';
import { ValidationFolderComponent } from '../ravitaillement/validation/validation-folder/validation-folder.component';
import { FichierService } from '../fichiers/data/fichier.service';
import { DemandeCarburant, RejectDemandePayload, ValidateDemandePayload } from '../../core/models/ravitaillement/demande-carburant.model';
import { DemandeNavState } from '../../core/models/ravitaillement/demande-nav-state.model';
import { Permission } from '../../core/models/auth/permission.enum';
import { AuthService } from '../../core/services/auth.service';
import { ImageLightboxComponent } from '../../shared/ui/image-lightbox/image-lightbox.component';
import { DrawerWalkComponent } from '../../shared/ui/drawer-walk/drawer-walk.component';
import { PreviewDrawerComponent } from '../../shared/ui/preview-drawer/preview-drawer.component';
import { RejectDemandeModalComponent } from '../../shared/ui/reject-demande-modal/reject-demande-modal.component';
import { ValidateDemandeModalComponent } from '../../shared/ui/validate-demande-modal/validate-demande-modal.component';

/** What the queue is for: decide (validate / reject), examine the high anomalies (same dossier, same decisions), or regularise (link the vehicle / the driver). */
export type CarburantMode = 'valider' | 'anomalies' | 'regulariser';

const TITLES: Record<CarburantMode, string> = {
  valider: 'Demande à valider',
  anomalies: 'Anomalie à examiner',
  regulariser: 'Demande à régulariser',
};

const FULL_STATE: Record<CarburantMode, DemandeNavState> = {
  valider: { from: 'validation', label: 'Validation' },
  anomalies: { from: 'anomalies', label: 'Anomalies' },
  regulariser: { from: 'historique', label: 'Historique' },
};

/**
 * The dossier of a fuel request in a side panel, opened from the Accueil on the queue it belongs to, with the walk « ‹ 3 / 6 › » (same dossier as the
 * Validation pane: figures, anomalies, links, documents). A decision follows the shared undo-window flow and moves on to the next request of the queue;
 * « regulariser » shows no decision, only the links. The SERVER decides who may (the bar is only hidden for who cannot validate).
 */
@Component({
  selector: 'app-carburant-drawer',
  imports: [PreviewDrawerComponent, DrawerWalkComponent, ValidationFolderComponent, ValidateDemandeModalComponent, RejectDemandeModalComponent, ImageLightboxComponent],
  template: `
    <app-preview-drawer [open]="open()" [wide]="true" [title]="titre()" (closed)="closed.emit()">
      <app-drawer-walk drawerHeader [position]="position()" [busy]="processing()" (previous)="voisine(-1)" (next)="voisine(1)" />
      @if (!demande()) {
        <p class="text-sm cd__loading" role="status">{{ failed() ? 'Impossible de charger cette demande.' : 'Chargement…' }}</p>
      }
      <app-validation-folder
        [demande]="demande()"
        [detail]="demande()"
        [fullState]="fullState()"
        [photoCompteurUrl]="photoCompteurUrl()"
        [photoFactureUrl]="photoFactureUrl()"
        [photoCompteurLoading]="photoCompteurLoading()"
        [photoFactureLoading]="photoFactureLoading()"
        [dynamicDocumentUrls]="dynamicDocumentUrls()"
        [processing]="processing()"
        [hasNext]="aSuivante()"
        [showActions]="peutDecider()"
        [showShortcuts]="false"
        [canEditPrix]="peutDecider()"
        (approve)="approve()"
        (reject)="rejectModalOpen.set(true)"
        (enlarge)="agrandie.set($event)"
        (changed)="rafraichir()"
      />
    </app-preview-drawer>

    @if (demande(); as d) {
      <app-validate-demande-modal [open]="validateModalOpen()" [matricule]="d.matricule" (confirmed)="confirmValidate($event)" (closed)="validateModalOpen.set(false)" />
      <app-reject-demande-modal [open]="rejectModalOpen()" [matricule]="d.matricule" [chauffeur]="d.chauffeur" (confirmed)="confirmReject($event)" (closed)="rejectModalOpen.set(false)" />
    }
    <app-image-lightbox [open]="agrandie() !== null" [src]="agrandie()?.url ?? null" [alt]="agrandie()?.alt ?? ''" (closed)="agrandie.set(null)" />
  `,
  styles: `
    .cd__loading {
      padding: var(--space-5);
      color: var(--color-text-secondary);
    }
  `,
})
export class CarburantDrawerComponent {
  private readonly service = inject(DemandeCarburantService);
  private readonly actions = inject(DemandeActionsService);
  private readonly fichiers = inject(FichierService);
  private readonly auth = inject(AuthService);

  readonly open = input(false);
  readonly mode = input<CarburantMode>('valider');
  /** The requests of the queue, oldest first. */
  readonly ids = input<number[]>([]);

  readonly closed = output<void>();
  /** A decision went through, or something was linked: the queue behind is out of date. */
  readonly changed = output<void>();

  protected readonly queue = signal<number[]>([]);
  protected readonly currentId = signal<number | null>(null);
  protected readonly demande = signal<DemandeCarburant | null>(null);
  protected readonly failed = signal(false);
  protected readonly processing = signal(false);
  protected readonly validateModalOpen = signal(false);
  protected readonly rejectModalOpen = signal(false);
  protected readonly agrandie = signal<{ url: string; alt: string } | null>(null);

  protected readonly photoCompteurUrl = signal<string | null>(null);
  protected readonly photoFactureUrl = signal<string | null>(null);
  protected readonly photoCompteurLoading = signal(false);
  protected readonly photoFactureLoading = signal(false);
  protected readonly dynamicDocumentUrls = signal<Map<number, string>>(new Map());

  protected readonly titre = computed(() => TITLES[this.mode()]);
  protected readonly fullState = computed(() => FULL_STATE[this.mode()]);
  /** Deciding is a validator's right; whoever only reads the anomalies or links a record sees the dossier without the bar. */
  protected readonly peutDecider = computed(() => this.mode() !== 'regulariser' && this.auth.hasPermission(Permission.RavitaillementValidate));
  protected readonly position = computed(() => {
    const index = this.queue().indexOf(this.currentId() ?? -1);
    return index >= 0 ? { index, total: this.queue().length } : null;
  });
  protected readonly aSuivante = computed(() => (this.position()?.index ?? 0) < this.queue().length - 1);

  /** Guards against a late answer for a request we already left. */
  private token = 0;

  constructor() {
    // Only opening / closing starts or ends the walk: the queue behind may be reloaded (`ids` changes) while a request is on screen.
    effect(() => {
      const open = this.open();
      untracked(() => {
        const ids = this.ids();
        if (open && ids.length > 0) {
          this.queue.set([...ids]);
          this.aller(ids[0]);
        } else if (!open) {
          this.reset();
        }
      });
    });
  }

  private reset(): void {
    this.token++;
    this.queue.set([]);
    this.currentId.set(null);
    this.demande.set(null);
    this.failed.set(false);
    this.validateModalOpen.set(false);
    this.rejectModalOpen.set(false);
    this.agrandie.set(null);
    this.revokeUrls();
  }

  private revokeUrls(): void {
    for (const url of [this.photoCompteurUrl(), this.photoFactureUrl(), ...this.dynamicDocumentUrls().values()]) {
      if (url) URL.revokeObjectURL(url);
    }
    this.photoCompteurUrl.set(null);
    this.photoFactureUrl.set(null);
    this.photoCompteurLoading.set(false);
    this.photoFactureLoading.set(false);
    this.dynamicDocumentUrls.set(new Map());
  }

  protected voisine(sens: -1 | 1): void {
    const id = this.currentId();
    const cible = id === null ? undefined : this.queue()[this.queue().indexOf(id) + sens];
    if (cible !== undefined) this.aller(cible);
  }

  private aller(id: number): void {
    const token = ++this.token;
    this.currentId.set(id);
    this.demande.set(null);
    this.failed.set(false);
    this.revokeUrls();
    this.service.get(id).subscribe({
      next: (demande) => {
        if (token !== this.token) return;
        this.demande.set(demande);
        this.chargerPieces(demande, token);
      },
      error: () => {
        if (token === this.token) this.failed.set(true);
      },
    });
  }

  private chargerPieces(demande: DemandeCarburant, token: number): void {
    if (demande.photoCompteurFichierId) {
      this.photoCompteurLoading.set(true);
      this.fichiers.fetchBlob(demande.photoCompteurFichierId).subscribe({
        next: (blob) => {
          if (token !== this.token) return;
          this.photoCompteurUrl.set(URL.createObjectURL(blob));
          this.photoCompteurLoading.set(false);
        },
        error: () => this.photoCompteurLoading.set(false),
      });
    }
    if (demande.photoFactureFichierId) {
      this.photoFactureLoading.set(true);
      this.fichiers.fetchBlob(demande.photoFactureFichierId).subscribe({
        next: (blob) => {
          if (token !== this.token) return;
          this.photoFactureUrl.set(URL.createObjectURL(blob));
          this.photoFactureLoading.set(false);
        },
        error: () => this.photoFactureLoading.set(false),
      });
    }
    for (const document of demande.documents ?? []) {
      this.fichiers.fetchBlob(document.fichierId).subscribe({
        next: (blob) => {
          if (token !== this.token) return;
          this.dynamicDocumentUrls.update((urls) => new Map(urls).set(document.documentTypeId, URL.createObjectURL(blob)));
        },
        error: () => undefined,
      });
    }
  }

  /** The price was corrected or a record linked: the dossier is read again (photos stay). In « regulariser », a request that is now linked leaves the queue. */
  protected rafraichir(): void {
    const id = this.currentId();
    if (id === null) return;
    this.service.get(id).subscribe((fresh) => {
      if (this.currentId() !== id) return;
      if (this.mode() === 'regulariser' && fresh.vehicleId && fresh.chauffeurId) {
        this.changed.emit();
        this.retirerEtContinuer(id);
        return;
      }
      this.demande.set(fresh);
    });
  }

  // ---- decisions ----

  protected approve(): void {
    const demande = this.demande();
    if (!demande) return;
    if (this.actions.hasHauteAnomalie(demande)) {
      this.validateModalOpen.set(true);
      return;
    }
    this.runApprove(demande);
  }

  protected confirmValidate(reason: ValidateDemandePayload): void {
    const demande = this.demande();
    this.validateModalOpen.set(false);
    if (demande) this.runApprove(demande, reason);
  }

  private runApprove(demande: DemandeCarburant, reason?: ValidateDemandePayload): void {
    this.actions.validate(demande, reason, this.hooks(demande));
  }

  protected confirmReject(payload: RejectDemandePayload): void {
    const demande = this.demande();
    this.rejectModalOpen.set(false);
    if (!demande) return;
    this.actions.reject(demande, payload, this.hooks(demande));
  }

  /**
   * The decision is held behind the « Annuler » toast: the request leaves the queue at once and the next one opens; an undo (or a refused request) puts it
   * back where it was and reopens it.
   */
  private hooks(demande: DemandeCarburant) {
    const id = demande.id;
    let index = 0;
    return {
      apply: () => {
        index = Math.max(0, this.queue().indexOf(id));
        this.retirerEtContinuer(id);
      },
      restore: () => {
        if (!this.open()) return;
        this.queue.update((all) => (all.includes(id) ? all : [...all.slice(0, index), id, ...all.slice(index)]));
        this.aller(id);
      },
      settled: () => this.changed.emit(),
    };
  }

  /** Takes a request out of the walk and opens the one that follows (the previous one when it was the last); the panel closes when none is left. */
  private retirerEtContinuer(id: number): void {
    const all = this.queue();
    const index = all.indexOf(id);
    const rest = all.filter((x) => x !== id);
    this.queue.set(rest);
    if (this.currentId() !== id) return;
    if (rest.length === 0) {
      this.closed.emit();
      return;
    }
    this.aller(rest[Math.min(Math.max(index, 0), rest.length - 1)]);
  }
}
