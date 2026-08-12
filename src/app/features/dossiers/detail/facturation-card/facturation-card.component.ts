import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DossierWorkflowService } from '../../data/dossier-workflow.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { Dossier, DossierStatus } from '../../../../core/models/dossier/dossier.model';
import { formatFcfa } from '../../../../core/utils/currency.util';
import { financialStatusVariant, FINANCIAL_STATUS_LABELS } from '../../../../core/utils/financial-status.util';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';
import { PaiementsCardComponent } from '../paiements-card/paiements-card.component';
import { DepensesCardComponent } from '../depenses-card/depenses-card.component';

@Component({
  selector: 'app-facturation-card',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    DsCardComponent,
    DsBadgeComponent,
    PreviewDrawerComponent,
    PaiementsCardComponent,
    DepensesCardComponent,
  ],
  templateUrl: './facturation-card.component.html',
  styleUrl: './facturation-card.component.scss',
})
export class FacturationCardComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly workflowService = inject(DossierWorkflowService);
  protected readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  protected readonly Permission = Permission;
  protected readonly formatFcfa = formatFcfa;
  protected readonly financialStatusVariant = financialStatusVariant;
  protected readonly financialStatusLabels = FINANCIAL_STATUS_LABELS;

  readonly dossier = input.required<Dossier>();
  readonly dossierUpdated = output<Dossier>();

  protected readonly confirmFormOpen = signal(false);
  protected readonly confirming = signal(false);
  protected readonly downloadingInvoice = signal(false);
  protected readonly paiementsDrawerOpen = signal(false);
  protected readonly depensesDrawerOpen = signal(false);

  protected readonly canDownloadInvoice = computed(
    () => this.dossier().statut === DossierStatus.Finalise && this.dossier().prix !== null
  );

  protected readonly confirmForm = this.fb.group({
    prix: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
  });

  protected openPaiementsDrawer(): void {
    this.paiementsDrawerOpen.set(true);
  }

  protected closePaiementsDrawer(): void {
    this.paiementsDrawerOpen.set(false);
  }

  protected openDepensesDrawer(): void {
    this.depensesDrawerOpen.set(true);
  }

  protected closeDepensesDrawer(): void {
    this.depensesDrawerOpen.set(false);
  }

  protected openConfirmForm(): void {
    this.confirmForm.reset({ prix: null });
    this.confirmFormOpen.set(true);
  }

  protected cancelConfirmForm(): void {
    this.confirmFormOpen.set(false);
  }

  protected confirmPrix(): void {
    if (this.confirmForm.invalid) {
      this.confirmForm.markAllAsTouched();
      return;
    }

    const prix = this.confirmForm.getRawValue().prix!;
    this.confirming.set(true);
    this.workflowService.confirmPrix(this.dossier().id, prix, this.dossier().updatedAt).subscribe({
      next: (updated) => {
        this.dossierUpdated.emit(updated);
        this.notifications.success('Prix confirmé.');
        this.confirming.set(false);
        this.confirmFormOpen.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.confirming.set(false);
        this.notifications.error(err.error?.message ?? 'Impossible de confirmer ce prix.');
      },
    });
  }

  protected downloadInvoice(): void {
    this.downloadingInvoice.set(true);
    this.workflowService.downloadInvoice(this.dossier().id).subscribe({
      next: (blob) => {
        this.downloadingInvoice.set(false);
        downloadBlob(blob, `facture_${this.dossier().reference}.pdf`);
      },
      error: () => {
        this.downloadingInvoice.set(false);
        this.notifications.error('Impossible de générer la facture.');
      },
    });
  }
}
