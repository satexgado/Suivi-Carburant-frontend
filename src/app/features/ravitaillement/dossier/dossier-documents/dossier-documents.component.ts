import { Component, computed, input, output, signal } from '@angular/core';
import { DemandeCarburant } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { FcfaPipe } from '../../../../shared';

interface DocumentTab {
  key: string;
  label: string;
  url: string | null;
  loading: boolean;
  /** The demande carries this document at all (an absent one keeps its tab, dashed, so the gap is visible). */
  present: boolean;
  missingLabel: string;
}

/**
 * Right column of the detail dossier: one tab per document (compteur, facture, then the demande's dynamic
 * documents) and a single viewer. The compteur tab overlays the entered mileage on the photo so the figure
 * read on the picture can be compared to the typed value. Presentational — blob URLs are owned by the page.
 */
@Component({
  selector: 'app-dossier-documents',
  imports: [FcfaPipe],
  templateUrl: './dossier-documents.component.html',
  styleUrl: './dossier-documents.component.scss',
})
export class DossierDocumentsComponent {
  readonly demande = input.required<DemandeCarburant>();
  readonly photoCompteurUrl = input<string | null>(null);
  readonly photoFactureUrl = input<string | null>(null);
  readonly photoCompteurLoading = input(false);
  readonly photoFactureLoading = input(false);
  readonly dynamicDocumentUrls = input<Map<number, string>>(new Map());

  readonly enlarge = output<{ url: string; alt: string }>();

  private readonly selectedKey = signal('compteur');
  /** Blob URLs the browser could not decode as an image (a corrupt or non-image file) — shown as unreadable, not as a broken icon. */
  private readonly unreadableUrls = signal<ReadonlySet<string>>(new Set());

  protected readonly tabs = computed<DocumentTab[]>(() => {
    const d = this.demande();
    return [
      {
        key: 'compteur',
        label: 'Compteur',
        url: this.photoCompteurUrl(),
        loading: this.photoCompteurLoading(),
        present: !!d.photoCompteurFichierId,
        missingLabel: 'Aucune photo jointe',
      },
      {
        key: 'facture',
        label: 'Facture',
        url: this.photoFactureUrl(),
        loading: this.photoFactureLoading(),
        present: !!d.photoFactureFichierId,
        missingLabel: 'Aucune facture jointe',
      },
      ...(d.documents ?? []).map((document) => {
        const url = this.dynamicDocumentUrls().get(document.documentTypeId) ?? null;
        return {
          key: `doc-${document.documentTypeId}`,
          label: document.label,
          url,
          loading: !url,
          present: true,
          missingLabel: 'Aucun document joint',
        };
      }),
    ];
  });

  protected readonly active = computed(() => this.tabs().find((tab) => tab.key === this.selectedKey()) ?? this.tabs()[0]);

  protected readonly unreadable = computed(() => {
    const url = this.active()?.url;
    return !!url && this.unreadableUrls().has(url);
  });

  protected markUnreadable(): void {
    const url = this.active()?.url;
    if (url) this.unreadableUrls.update((urls) => new Set(urls).add(url));
  }

  protected select(key: string): void {
    this.selectedKey.set(key);
  }

  protected enlargeActive(): void {
    const tab = this.active();
    if (tab?.url) this.enlarge.emit({ url: tab.url, alt: tab.label });
  }
}
