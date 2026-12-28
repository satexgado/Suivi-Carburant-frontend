import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { EMPTY, Subject, Subscription, catchError, debounceTime, switchMap, tap } from 'rxjs';
import { Permission } from '../../../core/models/auth/permission.enum';
import { AuthService } from '../../../core/services/auth.service';
import { RouterLink } from '@angular/router';
import { ApercuService } from '../apercu/apercu.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { FournisseurFormDrawerComponent } from './fournisseur-form-drawer.component';
import { FournisseurPanneauxComponent } from './fournisseur-panneaux.component';
import { ecartLabel, ecartVariant } from './fournisseur.util';
import { FicheFournisseur, Fournisseur, FournisseurFiltres, FournisseurStatut, FournisseursService } from './fournisseurs.service';

/**
 * « Fournisseurs » (Achats et matériel): the directory with what each one delivered over twelve months. The amounts are only
 * shown when the server sent them (`materiel:prix`); writing needs `materiel:catalogue`.
 */
@Component({
  selector: 'app-fournisseurs',
  imports: [LoadErrorComponent, FormsModule, DecimalPipe, DsCardComponent, DsBadgeComponent, RouterLink, FournisseurFormDrawerComponent, FournisseurPanneauxComponent],
  templateUrl: './fournisseurs.component.html',
  styleUrl: './fournisseurs.component.scss',
})
export class FournisseursComponent implements OnInit {
  private readonly service = inject(FournisseursService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly codes = inject(ApercuService);

  protected readonly canWrite = this.auth.hasPermission(Permission.MaterielCatalogue);
  protected readonly canSeePrices = this.auth.hasPermission(Permission.MaterielPrix);

  protected readonly fournisseurs = signal<Fournisseur[]>([]);
  protected readonly categories = signal<{ id: number; nom: string }[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly exporting = signal(false);
  protected readonly q = signal('');
  protected readonly categorie = signal<number | ''>('');
  protected readonly statut = signal<FournisseurStatut>('tous');
  protected readonly filtered = computed(() => !!this.q().trim() || this.categorie() !== '' || this.statut() !== 'tous');

  private readonly formulaire = viewChild.required(FournisseurFormDrawerComponent);
  private readonly panneaux = viewChild.required(FournisseurPanneauxComponent);
  protected readonly apercuFiche = signal<FicheFournisseur | null>(null);
  private apercuDemande: Subscription | null = null;

  private readonly recharger = new Subject<number>();

  ngOnInit(): void {
    this.codes.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.reload();
      // The supplier panel still open behind shows the same order: read it again too.
      const ouvert = this.apercuFiche()?.fournisseur.id;
      if (ouvert) this.service.fiche(ouvert).subscribe((fiche) => this.apercuFiche.set(fiche));
    });
    this.recharger
      .pipe(
        debounceTime(0),
        tap(() => this.loadFailed.set(false)),
        // Caught inside: a failed request must not end the stream, or no later reload would run.
        switchMap(() =>
          this.service.liste(this.filtres()).pipe(
            catchError(() => {
              this.loadFailed.set(true);
              this.loading.set(false);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (liste) => {
          this.fournisseurs.set(liste.data);
          this.categories.set(liste.categories);
          this.loading.set(false);
        },
      });
    this.reload();
  }

  protected reload(): void {
    this.recharger.next(0);
  }

  private filtres(): FournisseurFiltres {
    return { q: this.q(), categorie: this.categorie(), statut: this.statut() };
  }

  protected sousTitre(f: Fournisseur): string {
    return [f.contact, f.telephone].filter(Boolean).join(' · ') || '—';
  }

  protected categoriesDe(f: Fournisseur): string {
    return f.categories.map((c) => c.nom).join(', ') || '—';
  }

  protected readonly ecartLabel = ecartLabel;
  protected readonly ecartVariant = ecartVariant;

  protected exportXlsx(): void {
    this.exporting.set(true);
    this.service.export(this.filtres()).subscribe({
      next: (blob) => {
        downloadBlob(blob, `fournisseurs-${new Date().toISOString().slice(0, 10)}.xlsx`);
        this.exporting.set(false);
      },
      error: () => this.exporting.set(false),
    });
  }

  /** A figure of the table opens the matching panel of the supplier, without leaving the directory. */
  /** A click anywhere on a supplier's line opens its orders (the name, the figures and « Modifier » keep their own action). */
  protected ouvrirLigne(event: MouseEvent, f: Fournisseur): void {
    if ((event.target as HTMLElement).closest('a, button')) return;
    this.apercu(f, 'commandes');
  }

  protected apercu(f: Fournisseur, panneau: 'commandes' | 'articles' | 'documents'): void {
    // A slower answer for the previously clicked supplier must not replace this one.
    this.apercuDemande?.unsubscribe();
    this.apercuFiche.set(null);
    this.panneaux().ouvrir(panneau);
    this.apercuDemande = this.service.fiche(f.id).subscribe({
      next: (fiche) => this.apercuFiche.set(fiche),
      error: () => this.panneaux().fermer(),
    });
  }

  protected nouveau(): void {
    this.formulaire().ouvrir(null);
  }

  protected modifier(f: Fournisseur): void {
    this.formulaire().ouvrir(f);
  }
}
