import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RegionService } from './data/region.service';
import { SiteService } from './data/site.service';
import { MotifService } from './data/motif.service';
import { AdminMotif, AdminRegion, AdminSite } from '../../../core/models/admin/reference-data-admin.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/**
 * Admin CRUD for the Saisie form's Région/Site/Motif dropdowns (see plan §9) —
 * one combined screen, not three, since each entity is a single-field (plus
 * région for sites) full list with no pagination on the backend
 * (RegionController/SiteController/MotifController). Rename uses window.prompt()
 * rather than a full inline-edit UI, same lightweight pattern already used by
 * "Enregistrer ce rapport" (statistics-page.component.ts) — proportionate to how
 * thin these entities are.
 */
@Component({
  selector: 'app-reference-data',
  imports: [FormsModule, DsCardComponent],
  templateUrl: './reference-data.component.html',
  styleUrl: './reference-data.component.scss',
})
export class ReferenceDataComponent implements OnInit {
  private readonly regionService = inject(RegionService);
  private readonly siteService = inject(SiteService);
  private readonly motifService = inject(MotifService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected readonly regions = signal<AdminRegion[]>([]);
  protected readonly sites = signal<AdminSite[]>([]);
  protected readonly motifs = signal<AdminMotif[]>([]);
  protected readonly loading = signal(true);

  protected readonly newRegionName = signal('');
  protected readonly newSiteName = signal('');
  protected readonly newSiteRegionId = signal<number | null>(null);
  protected readonly newMotifName = signal('');

  ngOnInit(): void {
    this.reload();
  }

  private reload(): void {
    this.loading.set(true);
    this.regionService.list().subscribe({
      next: (regions) => {
        this.regions.set(regions);
        this.newSiteRegionId.set(this.newSiteRegionId() ?? regions[0]?.id ?? null);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.siteService.list().subscribe((sites) => this.sites.set(sites));
    this.motifService.list().subscribe((motifs) => this.motifs.set(motifs));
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

  protected renameRegion(region: AdminRegion): void {
    const nom = window.prompt('Nouveau nom de la région :', region.nom)?.trim();
    if (!nom || nom === region.nom) return;
    this.regionService.updateOne(region.id, nom).subscribe({
      next: () => {
        this.notifications.success('Région renommée.');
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
        this.regionService.delete(region.id).subscribe({
          next: () => {
            this.notifications.success('Région supprimée.');
            this.reload();
          },
          error: (err) => this.notifications.error(err?.error?.message ?? 'Impossible de supprimer cette région.'),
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

  protected renameSite(site: AdminSite): void {
    const nom = window.prompt('Nouveau nom du site :', site.nom)?.trim();
    if (!nom || nom === site.nom) return;
    this.siteService.updateOne(site.id, nom, site.regionId).subscribe({
      next: () => {
        this.notifications.success('Site renommé.');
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
        this.siteService.delete(site.id).subscribe({
          next: () => {
            this.notifications.success('Site supprimé.');
            this.reload();
          },
          error: (err) => this.notifications.error(err?.error?.message ?? 'Impossible de supprimer ce site.'),
        });
      });
  }

  protected addMotif(): void {
    const nom = this.newMotifName().trim();
    if (!nom) return;
    this.motifService.createOne(nom).subscribe({
      next: () => {
        this.newMotifName.set('');
        this.notifications.success(`Motif « ${nom} » créé.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer ce motif.'),
    });
  }

  protected renameMotif(motif: AdminMotif): void {
    const nom = window.prompt('Nouveau nom du motif :', motif.nom)?.trim();
    if (!nom || nom === motif.nom) return;
    this.motifService.updateOne(motif.id, nom).subscribe({
      next: () => {
        this.notifications.success('Motif renommé.');
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer ce motif.'),
    });
  }

  protected deleteMotif(motif: AdminMotif): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le motif', message: `Supprimer le motif « ${motif.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.motifService.delete(motif.id).subscribe({
          next: () => {
            this.notifications.success('Motif supprimé.');
            this.reload();
          },
          error: () => this.notifications.error('Impossible de supprimer ce motif.'),
        });
      });
  }
}
