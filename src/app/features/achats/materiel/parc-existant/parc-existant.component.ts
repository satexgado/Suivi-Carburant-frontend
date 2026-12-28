import { CrumbsComponent } from '../../../../shared/ui/crumbs/crumbs.component';
import { UnsavedChangesService } from '../../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../../core/unsaved/unsaved-guard.directive';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { AjoutDuJour, LigneParc, LigneParcEnvoi, MaterielEtat, OptionsParc, ResultatParc } from '../../../../core/models/achats/materiel.model';
import { DsBadgeComponent, DsBadgeVariant } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';

export type OngletParc = 'import' | 'saisie';
export type PhaseParc = 'depot' | 'verif' | 'fini';

const ETATS: Record<MaterielEtat, string> = { bon: 'Bon', moyen: 'Moyen', mauvais: 'Mauvais' };

/**
 * « Ajouter du matériel existant »: what was already in service before the module enters the inventory without a purchase request —
 * from an Excel file (checked line by line before anything is written) or typed by hand. The purchasing side only; the server checks
 * every line again when they are sent.
 */
@Component({
  selector: 'app-parc-existant',
  imports: [CrumbsComponent, UnsavedGuardDirective, FormsModule, RouterLink, DecimalPipe, DsBadgeComponent, DsCardComponent],
  templateUrl: './parc-existant.component.html',
  styleUrls: ['../materiel.shared.scss', './parc-existant.component.scss'],
})
export class ParcExistantComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly service = inject(MaterielService);
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  protected readonly etats = Object.entries(ETATS) as [MaterielEtat, string][];
  protected readonly canPrix = this.auth.hasPermission(Permission.MaterielPrix);
  protected readonly today = new Date().toISOString().slice(0, 7);

  protected readonly onglet = signal<OngletParc>('import');
  protected readonly options = signal<OptionsParc | null>(null);
  protected readonly busy = signal(false);

  // ---- import
  protected readonly phase = signal<PhaseParc>('depot');
  protected readonly nomFichier = signal('');
  protected readonly lignes = signal<LigneParc[]>([]);
  protected readonly categories = signal<{ id: number; nom: string }[]>([]);
  protected readonly resultat = signal<ResultatParc | null>(null);
  protected readonly glisse = signal(false);

  /** Importable: ready, or a new article whose category is chosen. */
  protected readonly importables = computed(() => this.lignes().filter((l) => this.estImportable(l)));
  protected readonly aCorriger = computed(() => this.lignes().filter((l) => l.statut === 'a_corriger').length);
  protected readonly nouveaux = computed(() => this.lignes().filter((l) => l.nouvelArticle && l.statut !== 'a_corriger').length);
  protected readonly sansCategorie = computed(() => this.lignes().filter((l) => l.statut === 'a_rattacher' && !l.categorieId).length);

  // ---- manual entry
  protected readonly article = signal('');
  protected readonly quantite = signal<string | number | null>(1);
  protected readonly projetId = signal<number | null>(null);
  protected readonly detenteurId = signal<number | null>(null);
  protected readonly etat = signal<MaterielEtat>('bon');
  protected readonly acquisition = signal('');
  protected readonly prix = signal<string | number | null>('');
  protected readonly garantie = signal('');
  protected readonly series = signal<string[]>([]);
  protected readonly photos = signal<File[]>([]);
  protected readonly ajouts = signal<AjoutDuJour[]>([]);

  /** The catalogue article the typed text points to (« Nom — CODE », the code, or the exact name); null = free text. */
  protected readonly articleChoisi = computed(() => {
    const t = this.norm(this.article());
    if (!t) return null;
    return this.options()?.articles.find((a) => this.norm(`${a.nom} — ${a.code}`) === t || this.norm(a.code) === t || this.norm(a.nom) === t) ?? null;
  });
  protected readonly modeSaisie = computed(() => this.articleChoisi()?.modeSuivi ?? 'unite');
  protected readonly qte = computed(() => {
    const q = this.quantite();
    const n = typeof q === 'number' ? q : Number(String(q ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  });
  protected readonly aideQuantite = computed(() => {
    const q = this.qte();
    if (q <= 0) return '';
    return this.modeSaisie() === 'unite' ? `${q} pièce${q > 1 ? 's' : ''} → ${q} code${q > 1 ? 's' : ''} MAT` : `${q} ${this.articleChoisi()?.unite ?? ''} ajouté(s) au stock`.trim();
  });
  protected readonly champsSerie = computed(() => (this.modeSaisie() === 'unite' && this.qte() >= 1 && this.qte() <= 12 && Number.isInteger(this.qte()) ? Array.from({ length: this.qte() }, (_, i) => i) : []));
  protected readonly peutAjouter = computed(() => {
    if (this.busy() || !this.article().trim() || !this.projetId() || this.qte() <= 0) return false;
    if (this.modeSaisie() === 'unite' && (!Number.isInteger(this.qte()) || this.qte() > 200)) return false;
    return true;
  });
  protected readonly libelleAjout = computed(() => (this.modeSaisie() === 'unite' && this.qte() > 0 ? `Ajouter ${this.qte()} pièce${this.qte() > 1 ? 's' : ''} à l’inventaire` : 'Ajouter à l’inventaire'));

  ngOnInit(): void {
    this.service.optionsParc().subscribe((o) => this.options.set(o));
    this.chargerAjouts();
  }

  protected setOnglet(o: OngletParc): void {
    this.onglet.set(o);
  }

  // ------------------------------------------------------------ import

  protected telechargerModele(): void {
    this.service.modeleParc().subscribe((blob) => downloadBlob(blob, 'modele-materiel-existant.xlsx'));
  }

  protected choisirFichier(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.lire(file);
  }

  protected deposer(event: DragEvent): void {
    event.preventDefault();
    this.glisse.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.lire(file);
  }

  private lire(file: File): void {
    if (file.size > 5 * 1024 * 1024) {
      this.notifications.error('Ce fichier dépasse 5 Mo.');
      return;
    }
    this.busy.set(true);
    this.service.verifierParc(file).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.nomFichier.set(file.name);
        // A new article without a category in the file starts in « Autre » (the purchasing side can change it on the line).
        const parDefaut = r.categories.find((c) => this.norm(c.nom) === 'autre')?.id ?? null;
        this.lignes.set(r.lignes.map((l) => (l.statut === 'a_rattacher' && !l.categorieId ? { ...l, categorieId: parDefaut } : l)));
        this.categories.set(r.categories);
        this.resultat.set(null);
        this.phase.set('verif');
      },
      error: () => this.busy.set(false),
    });
  }

  protected estImportable(l: LigneParc): boolean {
    return l.statut === 'pret' || (l.statut === 'a_rattacher' && !!l.categorieId);
  }

  protected choisirCategorie(l: LigneParc, id: number | string | null): void {
    const categorieId = id ? Number(id) : null;
    this.lignes.update((all) => all.map((x) => (x === l ? { ...x, categorieId } : x)));
  }

  protected recommencer(): void {
    this.phase.set('depot');
    this.lignes.set([]);
    this.nomFichier.set('');
    this.resultat.set(null);
  }

  protected importer(): void {
    const lignes = this.importables();
    if (lignes.length === 0 || this.busy()) return;
    this.busy.set(true);
    this.service.importerParc(lignes.map((l) => this.envoi(l))).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.resultat.set(r);
        this.phase.set('fini');
        this.chargerAjouts();
        this.unsaved.markSaved();
        this.notifications.success(`${r.pieces} pièce(s) et ${r.stocks} stock(s) ajouté(s) à l’inventaire.`);
      },
      error: () => this.busy.set(false),
    });
  }

  private envoi(l: LigneParc): LigneParcEnvoi {
    return {
      libelle: l.libelle, articleId: l.articleId, nouvelArticle: l.nouvelArticle, categorieId: l.categorieId, modeSuivi: l.modeSuivi, unite: l.unite, quantite: l.quantite,
      projetId: l.projetId, detenteurId: l.detenteurId, etat: l.etat, acquisition: l.acquisition, acquisitionPrecision: l.acquisitionPrecision, garantie: l.garantie, prix: l.prix, series: l.series,
    };
  }

  protected badge(l: LigneParc): { variant: DsBadgeVariant; label: string } {
    if (l.statut === 'a_corriger') return { variant: 'danger', label: 'À corriger' };
    if (l.statut === 'a_rattacher') return { variant: 'info', label: 'À rattacher' };
    return { variant: 'success', label: 'Prêt' };
  }

  protected etatLabel(etat: MaterielEtat | null): string {
    return etat ? ETATS[etat] : '—';
  }

  protected qteLabel(l: LigneParc): string {
    if (l.quantite == null) return '—';
    const n = new Intl.NumberFormat('fr-FR').format(l.quantite);
    return l.modeSuivi === 'quantite' ? `${n} ${l.unite}${l.quantite > 1 && l.unite === 'bobine' ? 's' : ''}` : n;
  }

  // ------------------------------------------------------------ manual entry

  protected setSerie(i: number, value: string): void {
    this.series.update((s) => {
      const next = [...s];
      next[i] = value;
      return next;
    });
  }

  protected choisirPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    const trop = files.find((f) => f.size > 10 * 1024 * 1024);
    if (trop) {
      this.notifications.error('Une photo dépasse 10 Mo.');
      return;
    }
    this.photos.update((p) => [...p, ...files].slice(0, 5));
  }

  protected retirerPhoto(i: number): void {
    this.photos.update((p) => p.filter((_, k) => k !== i));
  }

  protected ajouter(ensuite: 'voir' | 'autre'): void {
    if (!this.peutAjouter()) return;
    const a = this.articleChoisi();
    const unite = this.modeSaisie() === 'unite';
    const ligne: LigneParcEnvoi = {
      libelle: a?.nom ?? this.article().trim(),
      articleId: a?.id ?? null,
      nouvelArticle: false,
      modeSuivi: this.modeSaisie(),
      unite: a?.unite ?? 'pièce',
      quantite: this.qte(),
      projetId: this.projetId(),
      detenteurId: this.detenteurId(),
      etat: unite ? this.etat() : null,
      acquisition: this.acquisition() ? `${this.acquisition()}-01` : null,
      acquisitionPrecision: this.acquisition() ? 'mois' : null,
      garantie: this.garantie() ? this.finDeMois(this.garantie()) : null,
      prix: this.canPrix && this.prix() !== '' && this.prix() !== null ? Number(this.prix()) : null,
      series: unite ? this.series().map((s) => (s ?? '').trim()).filter(Boolean) : [],
    };
    this.busy.set(true);
    this.service.importerParc([ligne], this.photos()).subscribe({
      next: (r) => {
        this.busy.set(false);
        this.unsaved.markSaved();
        this.notifications.success(r.pieces > 0 ? `${r.pieces} pièce${r.pieces > 1 ? 's' : ''} ajoutée${r.pieces > 1 ? 's' : ''} à l’inventaire.` : 'Stock ajouté à l’inventaire.');
        if (ensuite === 'voir') {
          void this.router.navigate(['/achats/inventaire']);
          return;
        }
        this.article.set('');
        this.quantite.set(1);
        this.acquisition.set('');
        this.prix.set('');
        this.garantie.set('');
        this.series.set([]);
        this.photos.set([]);
        this.chargerAjouts();
      },
      error: () => this.busy.set(false),
    });
  }

  private finDeMois(month: string): string {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  }

  private chargerAjouts(): void {
    this.service.ajoutsDuJour().subscribe((r) => this.ajouts.set(r.data));
  }

  private norm(text: string): string {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
}
