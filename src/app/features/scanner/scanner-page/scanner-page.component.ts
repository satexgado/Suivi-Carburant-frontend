import { Component, inject, signal } from '@angular/core';
import { DocumentScannerComponent, ScanSessionResult } from '../../../shared/ui/document-scanner';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-scanner-page',
  imports: [DocumentScannerComponent],
  templateUrl: './scanner-page.component.html',
  styleUrl: './scanner-page.component.scss',
})
export class ScannerPageComponent {
  private readonly notifications = inject(NotificationService);

  // Incrémenté pour forcer Angular à détruire/recréer <app-document-scanner> (via le `track`
  // du @for côté template) — DocumentScannerComponent n'a lui-même aucune API de reset, et cette
  // page reste montée en permanence (pas de modale à fermer/rouvrir comme FileUploadComponent).
  protected readonly scannerInstance = signal(0);
  protected readonly sessionCompleted = signal(false);

  protected onSessionComplete(result: ScanSessionResult): void {
    this.sessionCompleted.set(true);
    this.notifications.success(
      `Document scanné (${result.pages.length} page${result.pages.length > 1 ? 's' : ''}) — téléchargement lancé.`
    );
  }

  protected startNewScan(): void {
    this.sessionCompleted.set(false);
    this.scannerInstance.update((n) => n + 1);
  }
}
