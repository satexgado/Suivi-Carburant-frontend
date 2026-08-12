import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { EmptyStateComponent } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';

@Component({
  selector: 'app-validation',
  imports: [RouterLink, DatePipe, EmptyStateComponent, DsCardComponent, DsPaginationComponent],
  templateUrl: './validation.component.html',
  styleUrl: './validation.component.scss',
})
export class ValidationComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly badges = inject(RavitaillementBadgeService);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly processingId = signal<number | null>(null);

  private page = 1;

  ngOnInit(): void {
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected approve(demande: DemandeCarburant): void {
    this.processingId.set(demande.id);
    this.demandeService.validateDemande(demande.id).subscribe({
      next: () => {
        this.notifications.success(`Demande « ${demande.matricule} » validée.`);
        this.processingId.set(null);
        this.load();
        this.badges.refreshPending();
      },
      error: () => this.processingId.set(null),
    });
  }

  protected reject(demande: DemandeCarburant): void {
    this.confirmDialog
      .confirm({ title: 'Rejeter la demande', message: `Rejeter la demande de « ${demande.matricule} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.processingId.set(demande.id);
        this.demandeService.reject(demande.id).subscribe({
          next: () => {
            this.notifications.success(`Demande « ${demande.matricule} » rejetée.`);
            this.processingId.set(null);
            this.load();
            this.badges.refreshPending();
          },
          error: () => this.processingId.set(null),
        });
      });
  }

  private load(): void {
    this.loading.set(true);
    this.demandeService.pendingList({ page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
