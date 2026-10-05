import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { ChauffeurService } from '../data/chauffeur.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { ChauffeurOverview } from '../../../core/models/chauffeur/chauffeur-overview.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { DetailHeaderComponent, FcfaPipe, KpiTileComponent, RefreshToastComponent, SummarySentenceComponent } from '../../../shared';

const fr = (value: number, decimals = 0): string => value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/**
 * Chauffeur detail — same layout as the vehicle detail: header with the actions menu, a server-written summary sentence,
 * four key figures (pleins, spend, consumption, missing invoices), the latest pleins with their justificatifs and the
 * vehicles driven. The figures come from GET /chauffeurs/:id/overview (demande content: only asked of whoever may read
 * ravitaillement).
 */
@Component({
  selector: 'app-chauffeur-detail',
  imports: [
    RouterLink,
    DatePipe,
    DsCardComponent,
    DsBadgeComponent,
    DsAvatarComponent,
    DsDropdownMenuComponent,
    DetailHeaderComponent,
    KpiTileComponent,
    SummarySentenceComponent,
    RefreshToastComponent,
    FcfaPipe,
  ],
  templateUrl: './chauffeur-detail.component.html',
  styleUrl: './chauffeur-detail.component.scss',
})
export class ChauffeurDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly Permission = Permission;

  /** Concurrent-edit detection — see load()/reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;
  private currentChauffeurId: number | null = null;

  protected readonly chauffeur = signal<Chauffeur | null>(null);
  protected readonly loading = signal(true);
  protected readonly overview = signal<ChauffeurOverview | null>(null);
  protected readonly overviewLoading = signal(false);

  protected readonly canSeeDemandes = computed(() =>
    this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate])
  );

  protected readonly fr = fr;

  /** « 1 plein sur 2 » — how often a plein of the window lacks its invoice. */
  protected readonly missingRatio = computed(() => {
    const m = this.overview()?.missingInvoices;
    if (!m || m.last3Months === 0) return '';
    const every = Math.round(m.pleinsLast3Months / m.last3Months);
    return every <= 1 ? 'tous les pleins' : `1 plein sur ${every}`;
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentChauffeurId = id;
      this.load(id);
      if (this.canSeeDemandes()) {
        this.loadOverview(id);
      }
    });
  }

  protected openDemande(demandeId: number): void {
    const chauffeurId = this.currentChauffeurId;
    this.router.navigate(['/demandes', demandeId], { state: { from: 'chauffeur', chauffeurId } });
  }

  /** "Actualiser" on the refresh-toast — reloads the chauffeur and dismisses the toast. Never automatic. */
  protected reloadAfterRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
    if (this.currentChauffeurId !== null) {
      this.load(this.currentChauffeurId);
    }
  }

  /** ✕ dismiss on the refresh-toast — hides it without reloading. */
  protected dismissRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
  }

  /** Quick activate/deactivate toggle — bypasses the full edit form (same pattern as vehicle-detail.component.ts). */
  protected toggleActif(): void {
    const chauffeur = this.chauffeur();
    if (!chauffeur) {
      return;
    }
    const nextActif = !chauffeur.actif;
    const verb = nextActif ? 'réactiver' : 'désactiver';
    this.confirmDialog
      .confirm({ title: 'Confirmer', message: `Voulez-vous ${verb} le chauffeur "${chauffeur.nom}" ?` })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.chauffeurService.updateActif(chauffeur.id, nextActif).subscribe((updated) => {
          this.chauffeur.set({ ...chauffeur, ...updated });
          // Re-arm the concurrent-edit watcher against the new updatedAt — otherwise the next poll compares against the
          // stale baseline from load() and this self-triggered change falsely surfaces as "modified by someone else".
          this.remoteUpdate.start(() => this.chauffeurService.getUpdatedAt(chauffeur.id), updated.updatedAt);
          this.notifications.success(nextActif ? 'Chauffeur réactivé.' : 'Chauffeur désactivé.');
        });
      });
  }

  protected deleteChauffeur(): void {
    const chauffeur = this.chauffeur();
    if (!chauffeur) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Supprimer le chauffeur',
        message: `Supprimer le chauffeur "${chauffeur.nom}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        // Same flow as the file library: leave the page now, the real DELETE only fires once the « Annuler » toast expires.
        const svc = this.chauffeurService;
        this.router.navigate(['/chauffeurs']);
        this.deferredDelete.scheduleDeletion({
          key: `chauffeurs:${chauffeur.id}`,
          message: `${chauffeur.nom} supprimé.`,
          delete$: () => svc.delete(chauffeur.id),
          onUndo: () => this.router.navigate(['/chauffeurs', chauffeur.id]),
        });
      });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.chauffeurService.get(id).subscribe({
      next: (chauffeur) => {
        this.chauffeur.set(chauffeur);
        this.loading.set(false);
        this.remoteUpdate.start(() => this.chauffeurService.getUpdatedAt(id), chauffeur.updatedAt);
      },
      error: () => this.loading.set(false),
    });
  }

  /** A failure leaves the page without its figures (header stays) — never a toast. */
  private loadOverview(id: number): void {
    this.overviewLoading.set(true);
    this.overview.set(null);
    this.chauffeurService.getOverview(id).subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.overviewLoading.set(false);
      },
      error: () => this.overviewLoading.set(false),
    });
  }
}
