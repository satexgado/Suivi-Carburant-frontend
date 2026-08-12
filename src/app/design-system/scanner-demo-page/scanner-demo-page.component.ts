import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DocumentScannerComponent, ScanSessionResult } from '../../shared/ui/document-scanner';

@Component({
  selector: 'app-scanner-demo-page',
  standalone: true,
  imports: [RouterLink, DocumentScannerComponent],
  templateUrl: './scanner-demo-page.component.html',
  styleUrl: './scanner-demo-page.component.scss',
})
export class ScannerDemoPageComponent {
  protected readonly theme = signal<'light' | 'dark'>('light');
  protected readonly lastResult = signal<ScanSessionResult | null>(null);

  protected toggleTheme(): void {
    this.theme.update((t) => (t === 'light' ? 'dark' : 'light'));
  }

  protected onSessionComplete(result: ScanSessionResult): void {
    // Prototype-only sink — no real upload wiring yet, see plan "Hors périmètre".
    console.log('[scanner demo] session complete', result);
    this.lastResult.set(result);
  }
}
