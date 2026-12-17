import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RegionService } from './data/region.service';
import { SiteService } from './data/site.service';
import { AdminRegion, AdminSite } from '../../../core/models/admin/reference-data-admin.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

/**
 * Admin CRUD for the Saisie form's Région/Site dropdowns (see plan §9, addendum 11) —
 * split off from the former combined "Régions, sites, motifs, domaines d'activité et
 * types de véhicule" screen, which had grown to 5 sections on one page. Motifs/
 * Domaines d'activité/Types de véhicule now live on their own screen
 * (see ReferenceDataMotifsComponent).
 *
 * Rename is an inline edit directly in the row (click the pencil, the label
 * becomes an input with confirm/cancel icon buttons) — same interaction as the
 * file library's rename in its preview-drawer (fichier-list.component.ts), just
 * without a drawer since these entities are name-only.
 */
@Component({
  selector: 'app-reference-data',
  imports: [LoadErrorComponent, PluralPipe, FormsModule, DsCardComponent],
  templateUrl: './reference-data.component.html',
  styleUrl: './reference-data.component.scss',
})
export class ReferenceDataComponent implements OnInit {
  private readonly regionService = inject(RegionService);
  private readonly siteService = inject(SiteService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly undoToast = inject(UndoToastService);

  protected readonly regions = signal<AdminRegion[]>([]);
  protected readonly sites = signal<AdminSite[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  protected readonly newRegionName = signal('');
  protected readonly newSiteName = signal('');
  protected readonly newSiteRegionId = signal<number | null>(null);

  protected readonly editingRegionId = signal<number | null>(null);
  protected readonly editRegionName = signal('');
  protected readonly editingSiteId = signal<number | null>(null);
  protected readonly editSiteName = signal('');

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.regionService.list().subscribe({
      next: (regions) => {
        this.regions.set(regions.filter((r) => !this.undoToast.isPending(`regions:${r.id}`)));
        this.newSiteRegionId.set(this.newSiteRegionId() ?? regions[0]?.id ?? null);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
    this.siteService.list().subscribe((sites) => this.sites.set(sites.filter((s) => !this.undoToast.isPending(`sites:${s.id}`))));
  }

  protected addRegion(): void {
    const nom = this.newRegionName().trim();
    if (!nom) return;
    this.regionService.createOne(nom).subscribe({
      next: () => {
        this.newRegionName.set('');
        this.notifications.success(`Région « ${nom} » créée.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer cette région.'),
    });
  }

  protected startEditRegion(region: AdminRegion): void {
    this.editRegionName.set(region.nom);
    this.editingRegionId.set(region.id);
  }

  protected cancelEditRegion(): void {
    this.editingRegionId.set(null);
  }

  protected confirmEditRegion(region: AdminRegion): void {
    const nom = this.editRegionName().trim();
    if (!nom || nom === region.nom) {
      this.editingRegionId.set(null);
      return;
    }
    this.regionService.updateOne(region.id, nom).subscribe({
      next: () => {
        this.notifications.success('Région renommée.');
        this.editingRegionId.set(null);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer cette région.'),
    });
  }

  protected deleteRegion(region: AdminRegion): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer la région', message: `Supprimer la région « ${region.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.regionService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.regions,
          match: (r) => r.id === region.id,
          key: `regions:${region.id}`,
          message: `Région « ${region.nom} » supprimée.`,
          delete$: () => svc.delete(region.id),
          onDeleted: () => this.reload(),
        });
      });
  }

  protected addSite(): void {
    const nom = this.newSiteName().trim();
    const regionId = this.newSiteRegionId();
    if (!nom || !regionId) return;
    this.siteService.createOne(nom, regionId).subscribe({
      next: () => {
        this.newSiteName.set('');
        this.notifications.success(`Site « ${nom} » créé.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer ce site.'),
    });
  }

  protected startEditSite(site: AdminSite): void {
    this.editSiteName.set(site.nom);
    this.editingSiteId.set(site.id);
  }

  protected cancelEditSite(): void {
    this.editingSiteId.set(null);
  }

  protected confirmEditSite(site: AdminSite): void {
    const nom = this.editSiteName().trim();
    if (!nom || nom === site.nom) {
      this.editingSiteId.set(null);
      return;
    }
    this.siteService.updateOne(site.id, nom, site.regionId).subscribe({
      next: () => {
        this.notifications.success('Site renommé.');
        this.editingSiteId.set(null);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer ce site.'),
    });
  }

  protected deleteSite(site: AdminSite): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le site', message: `Supprimer le site « ${site.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.siteService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.sites,
          match: (s) => s.id === site.id,
          key: `sites:${site.id}`,
          message: `Site « ${site.nom} » supprimé.`,
          delete$: () => svc.delete(site.id),
          onDeleted: () => this.reload(),
        });
      });
  }
}
