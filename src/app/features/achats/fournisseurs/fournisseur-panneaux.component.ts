import { ApercuLinkDirective } from '../apercu/apercu-link.directive';
import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { FichierService } from '../../fichiers/data/fichier.service';
import { ecartLabel, ecartVariant, jour, livraisonLabel, livraisonVariant, resume } from './fournisseur.util';
import { CommandeFournisseur, FicheFournisseur, Justificatif } from './fournisseurs.service';

export type Panneau = 'commandes' | 'commande' | 'articles' | 'documents' | 'infos';
type FiltreDocuments = 'tous' | 'bon_commande' | 'facture';

/**
 * The side panels of a supplier (orders, one order, articles, documents, fiche), shared by its page and the directory.
 * The host gives the data (`null` while it loads) and calls `ouvrir`.
 */
@Component({
  selector: 'app-fournisseur-panneaux',
  imports: [ApercuLinkDirective, DecimalPipe, RouterLink, DsBadgeComponent, PreviewDrawerComponent],
  templateUrl: './fournisseur-panneaux.component.html',
  styleUrl: './fournisseur-panneaux.component.scss',
})
export class FournisseurPanneauxComponent {
  private readonly fichiers = inject(FichierService);

  readonly fiche = input<FicheFournisseur | null>(null);
  readonly canWrite = input(false);
  readonly canSeePrices = input(false);
  readonly saving = input(false);
  /** Away from the supplier's own page: the title names the supplier and the footer leads to it. */
  readonly lienFiche = input(false);

  readonly modifier = output<void>();
  readonly basculerActif = output<void>();

  protected readonly panneau = signal<Panneau | null>(null);
  protected readonly commande = signal<CommandeFournisseur | null>(null);
  /** The order was opened from the orders panel: offer the way back. */
  protected readonly depuisListe = signal(false);
  protected readonly filtre = signal<FiltreDocuments>('tous');

  protected readonly documents = computed(() => (this.fiche()?.justificatifs ?? []).filter((j) => this.filtre() === 'tous' || j.type === this.filtre()));
  protected readonly filtres = computed(() => {
    const tous = this.fiche()?.justificatifs ?? [];
    const de = (type: Justificatif['type']) => tous.filter((j) => j.type === type).length;
    return [
      { valeur: 'tous' as const, label: `Tous · ${tous.length}` },
      { valeur: 'bon_commande' as const, label: `Bons de commande · ${de('bon_commande')}` },
      { valeur: 'facture' as const, label: `Factures · ${de('facture')}` },
    ];
  });

  /** The twelve months as points of a 300 × 40 drawing. */
  protected readonly courbe = computed(() => {
    const mois = this.fiche()?.infos.parMois ?? [];
    const max = Math.max(1, ...mois.map((m) => m.valeur));
    const points = mois.map((m, i) => ({ x: 3 + (i * 294) / Math.max(1, mois.length - 1), y: 37 - (m.valeur / max) * 33 }));
    const ligne = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return { ligne, aire: `3,37 ${ligne} 297,37`, dernier: points.at(-1) };
  });

  protected readonly ecartLabel = ecartLabel;
  protected readonly ecartVariant = ecartVariant;
  protected readonly jour = jour;
  protected readonly livraisonLabel = livraisonLabel;
  protected readonly livraisonVariant = livraisonVariant;
  protected readonly resume = resume;

  ouvrir(panneau: Exclude<Panneau, 'commande'>): void {
    this.filtre.set('tous');
    this.panneau.set(panneau);
  }

  ouvrirCommande(c: CommandeFournisseur, depuisListe = false): void {
    this.commande.set(c);
    this.depuisListe.set(depuisListe);
    this.panneau.set('commande');
  }

  fermer(): void {
    this.panneau.set(null);
  }

  protected demanderModification(): void {
    this.fermer();
    this.modifier.emit();
  }

  protected titre(): string {
    const titres: Record<Panneau, string> = {
      commandes: 'Commandes',
      commande: this.commande() ? `Commande du ${jour(this.commande()!.date)}` : 'Commande',
      articles: 'Articles fournis',
      documents: 'Justificatifs',
      infos: 'Informations de la fiche',
    };
    const panneau = this.panneau();
    if (panneau === null) return '';
    const nom = this.lienFiche() && panneau !== 'commande' ? this.fiche()?.fournisseur.nom : null;
    return nom ? `${titres[panneau]} · ${nom}` : titres[panneau];
  }

  protected nomDocument(j: Justificatif): string {
    const extension = j.nom?.includes('.') ? j.nom.slice(j.nom.lastIndexOf('.')) : '';
    return j.numero ? `${j.typeLabel} ${j.numero}${extension}` : (j.nom ?? j.typeLabel);
  }

  protected extension(j: Justificatif): string {
    return j.nom?.includes('.') ? j.nom.slice(j.nom.lastIndexOf('.') + 1).toUpperCase() : 'DOC';
  }

  protected ouvrirFichier(j: Justificatif): void {
    this.fichiers.fetchBlob(j.fichierId).subscribe((blob) => {
      if (blob.type.startsWith('image/') || blob.type === 'application/pdf') {
        window.open(URL.createObjectURL(blob), '_blank');
      } else {
        downloadBlob(blob, j.nom ?? 'justificatif');
      }
    });
  }
}
