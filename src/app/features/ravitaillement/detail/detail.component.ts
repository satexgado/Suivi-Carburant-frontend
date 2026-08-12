import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { FichierService } from '../../fichiers/data/fichier.service';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';

@Component({
  selector: 'app-demande-detail',
  imports: [RouterLink, DatePipe, DsCardComponent, DsBadgeComponent],
  templateUrl: './detail.component.html',
  styleUrl: './detail.component.scss',
})
export class DetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly fichierService = inject(FichierService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly badges = inject(RavitaillementBadgeService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;
  protected readonly StatutDemande = StatutDemande;

  protected readonly demande = signal<DemandeCarburant | null>(null);
  protected readonly loading = signal(true);
  protected readonly processing = signal(false);
  protected readonly photoCompteurUrl = signal<string | null>(null);
  protected readonly photoFactureUrl = signal<string | null>(null);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.load(id);
  }

  protected statutVariant(statut: StatutDemande): DsBadgeVariant {
    switch (statut) {
      case StatutDemande.Valide:
        return 'success';
      case StatutDemande.Rejete:
        return 'danger';
      default:
        return 'neutral';
    }
  }

  protected statutLabel(statut: StatutDemande): string {
    switch (statut) {
      case StatutDemande.Valide:
        return 'Validée';
      case StatutDemande.Rejete:
        return 'Rejetée';
      default:
        return 'En attente';
    }
  }

  protected approve(): void {
    const demande = this.demande();
    if (!demande) return;
    this.processing.set(true);
    this.demandeService.validateDemande(demande.id).subscribe({
      next: (updated) => {
        this.demande.set(updated);
        this.processing.set(false);
        this.notifications.success('Demande validée.');
        this.badges.refreshPending();
      },
      error: () => this.processing.set(false),
    });
  }

  protected reject(): void {
    const demande = this.demande();
    if (!demande) return;
    this.confirmDialog
      .confirm({ title: 'Rejeter la demande', message: `Rejeter la demande de « ${demande.matricule} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.processing.set(true);
        this.demandeService.reject(demande.id).subscribe({
          next: (updated) => {
            this.demande.set(updated);
            this.processing.set(false);
            this.notifications.success('Demande rejetée.');
            this.badges.refreshPending();
          },
          error: () => this.processing.set(false),
        });
      });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.demandeService.get(id).subscribe({
      next: (demande) => {
        this.demande.set(demande);
        this.loading.set(false);
        if (demande.photoCompteurFichierId) {
          this.fichierService.fetchBlob(demande.photoCompteurFichierId).subscribe((blob) => this.photoCompteurUrl.set(URL.createObjectURL(blob)));
        }
        if (demande.photoFactureFichierId) {
          this.fichierService.fetchBlob(demande.photoFactureFichierId).subscribe((blob) => this.photoFactureUrl.set(URL.createObjectURL(blob)));
        }
      },
      error: () => this.loading.set(false),
    });
  }
}
