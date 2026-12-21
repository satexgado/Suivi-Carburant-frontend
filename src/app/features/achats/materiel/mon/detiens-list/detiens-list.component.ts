import { ApercuLinkDirective } from '../../../apercu/apercu-link.directive';
import { Component, HostListener, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Materiel, StockLigne } from '../../../../../core/models/achats/materiel.model';
import { relativeDate, shortDate } from '../../materiel.util';
import { uniteAccordee } from '../../utilisation-drawer/utilisation-drawer.component';

type Filtre = 'toutes' | 'mauvais' | 'reparation' | 'attente';
type Affichage = 'projet' | 'liste';

interface Point {
  piece: Materiel;
  kind: 'mauvais' | 'transfert';
  titre: string;
  detail: string;
}

interface Groupe {
  nom: string;
  pieces: Materiel[];
  stocks: StockLigne[];
}

const ICONES: { re: RegExp; icone: string }[] = [
  { re: /mesure/i, icone: 'fa-ruler-combined' },
  { re: /s[ée]curit/i, icone: 'fa-hard-hat' },
  { re: /[ée]lectroportatif/i, icone: 'fa-bolt' },
  { re: /outil/i, icone: 'fa-wrench' },
  { re: /inform|[ée]lectron/i, icone: 'fa-laptop' },
];

/**
 * « Ce que je détiens » — the pieces and the consumables in my name, in one list. Counters double as filters, the points that need me come first with their own
 * action, and each row carries ONE main action (the rest sits in the « ⋯ » menu). Everything shown comes from the server's
 * own fields and rights (`can.*`): the screen never re-derives who may do what.
 */
@Component({
  selector: 'app-materiel-detiens-list',
  imports: [ApercuLinkDirective, FormsModule],
  templateUrl: './detiens-list.component.html',
  styleUrl: './detiens-list.component.scss',
})
export class DetiensListComponent {
  readonly pieces = input.required<Materiel[]>();
  readonly stocks = input<StockLigne[]>([]);
  /** Ids of the pending movements I proposed myself (the only ones I may cancel). */
  readonly annulables = input<number[]>([]);
  readonly busy = input(false);

  readonly transferer = output<Materiel>();
  readonly remettre = output<Materiel>();
  readonly signaler = output<Materiel>();
  readonly remplacer = output<Materiel>();
  readonly annuler = output<number>();
  /** A consumable: declare what was used (or lost), or hand part of it over. */
  readonly utiliser = output<StockLigne>();
  readonly transfererStock = output<StockLigne>();
  protected readonly uniteAccordee = uniteAccordee;

  protected readonly filtre = signal<Filtre>('toutes');
  protected readonly recherche = signal('');
  protected readonly projet = signal('');
  protected readonly affichage = signal<Affichage>('projet');
  protected readonly menuOuvert = signal<number | null>(null);
  /** The consumable whose menu is open (stock ids and piece ids overlap). */
  protected readonly menuStock = signal<number | null>(null);
  protected readonly replies = signal<Record<string, boolean>>({});

  private enReparation(p: Materiel): boolean {
    return p.statut === 'reparation';
  }

  private mauvais(p: Materiel): boolean {
    return p.etat === 'mauvais' && !this.enReparation(p);
  }

  protected readonly compteurs = computed(() => {
    const l = this.pieces();
    return {
      toutes: l.length + this.stocks().length,
      mauvais: l.filter((p) => this.mauvais(p)).length,
      reparation: l.filter((p) => this.enReparation(p)).length,
      attente: l.filter((p) => !!p.mouvementEnAttente).length,
    };
  });

  protected readonly projets = computed(() => [...new Set([...this.pieces(), ...this.stocks()].map((p) => p.projet?.nom).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'fr')));

  /** What asks for something from me: a piece in bad state, a transfer nobody answered yet. */
  protected readonly points = computed<Point[]>(() => {
    const out: Point[] = [];
    for (const p of this.pieces()) {
      if (this.mauvais(p)) {
        const garantie = p.garantie?.statut === 'sous_garantie' ? ` · encore sous garantie ${p.garantie.joursRestants} jour${p.garantie.joursRestants > 1 ? 's' : ''} : un remplacement peut être pris en charge.` : '';
        out.push({ piece: p, kind: 'mauvais', titre: `${p.libelle} — en mauvais état`, detail: `Signalé${garantie ? '' : '.'}${garantie}` });
      }
      const m = p.mouvementEnAttente;
      if (m) {
        out.push({
          piece: p,
          kind: 'transfert',
          titre: `${p.libelle} — ${m.type === 'remise' ? 'remise' : 'transfert'} à ${m.vers ?? 'une personne'}`,
          detail: `Proposé ${relativeDate(m.depuis)}. ${m.enRetard ? 'Sans réponse depuis plus de 48 h : signalé au responsable.' : 'Au-delà de 48 h sans réponse, le transfert est signalé au responsable.'}`,
        });
      }
    }
    return out;
  });

  protected readonly filtrees = computed(() => {
    const f = this.filtre();
    const q = this.recherche().trim().toLowerCase();
    const projet = this.projet();
    return this.pieces().filter((p) => {
      if (f === 'mauvais' && !this.mauvais(p)) return false;
      if (f === 'reparation' && !this.enReparation(p)) return false;
      if (f === 'attente' && !p.mouvementEnAttente) return false;
      if (projet && p.projet?.nom !== projet) return false;
      return !q || [p.libelle, p.code, p.serie ?? ''].some((v) => v.toLowerCase().includes(q));
    });
  });

  /** Consumables have no state, repair or pending offer: any filter other than « Tout » leaves them out. */
  protected readonly stocksFiltres = computed(() => {
    if (this.filtre() !== 'toutes') return [];
    const q = this.recherche().trim().toLowerCase();
    const projet = this.projet();
    return this.stocks().filter((s) => (!projet || s.projet?.nom === projet) && (!q || [s.libelle, s.code ?? ''].some((v) => v.toLowerCase().includes(q))));
  });

  protected readonly groupes = computed<Groupe[]>(() => {
    const map = new Map<string, Groupe>();
    const groupe = (projet: string | undefined): Groupe => {
      const nom = projet ?? 'Sans projet';
      const g = map.get(nom) ?? { nom, pieces: [], stocks: [] };
      map.set(nom, g);
      return g;
    };
    for (const p of this.filtrees()) groupe(p.projet?.nom).pieces.push(p);
    for (const s of this.stocksFiltres()) groupe(s.projet?.nom).stocks.push(s);
    return [...map.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  });

  protected toggleGroupe(nom: string): void {
    this.replies.update((r) => ({ ...r, [nom]: !r[nom] }));
  }

  protected ouvert(nom: string): boolean {
    return !this.replies()[nom];
  }

  protected setFiltre(f: Filtre): void {
    this.filtre.set(this.filtre() === f && f !== 'toutes' ? 'toutes' : f);
  }

  protected icone(p: Materiel): string {
    return ICONES.find((i) => i.re.test(p.categorie ?? ''))?.icone ?? 'fa-toolbox';
  }

  protected etatClasse(etat: string): string {
    return etat === 'bon' ? 'dl-pill--ok' : etat === 'moyen' ? 'dl-pill--warn' : 'dl-pill--bad';
  }

  protected garantieLabel(p: Materiel): string | null {
    const g = p.garantie;
    if (!g) return null;
    if (g.statut === 'expiree') return 'Garantie expirée';
    if (g.bientot) return `Garantie : ${g.joursRestants} jour${g.joursRestants > 1 ? 's' : ''} restant${g.joursRestants > 1 ? 's' : ''}`;
    return p.garantieJusquAu ? `Garantie jusqu’au ${new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(p.garantieJusquAu))}` : 'Sous garantie';
  }

  /** « Remise de Awa Ndiaye · 12 sept. 2026 », « Remise du magasin · … ». */
  protected origine(p: Materiel): string | null {
    const d = p.dernierMouvement;
    if (!d) return null;
    const de = d.de ? ` de ${d.de}` : d.type === 'remise' ? ' du magasin' : '';
    return `${d.typeLabel}${de} · ${shortDate(d.at)}`;
  }

  protected retourPrevu(p: Materiel): string | null {
    return p.reparation?.retourPrevu ? shortDate(p.reparation.retourPrevu) : null;
  }

  protected depuisLe(p: Materiel): string | null {
    return p.reparation?.depuis ? shortDate(p.reparation.depuis) : null;
  }

  protected depuisRelatif(iso: string): string {
    return relativeDate(iso);
  }

  /** The one main action of a row: replace a bad piece, else hand it over. None while at the repairer or while an offer waits. */
  protected principale(p: Materiel): 'remplacer' | 'transferer' | null {
    if (this.enReparation(p) || p.mouvementEnAttente) return null;
    if (p.etat === 'mauvais' && p.can.demanderRemplacement) return 'remplacer';
    return p.can.transferer ? 'transferer' : null;
  }

  protected aMenu(p: Materiel): boolean {
    return !this.enReparation(p) && !p.mouvementEnAttente && (p.can.signalerEtat || p.can.transferer);
  }

  protected peutAnnuler(p: Materiel): boolean {
    return !!p.mouvementEnAttente && this.annulables().includes(p.mouvementEnAttente.id);
  }

  protected toggleMenu(event: Event, id: number): void {
    event.stopPropagation();
    this.menuStock.set(null);
    this.menuOuvert.set(this.menuOuvert() === id ? null : id);
  }

  protected choisir(action: 'signaler' | 'remettre' | 'transferer', piece: Materiel): void {
    this.menuOuvert.set(null);
    if (action === 'signaler') this.signaler.emit(piece);
    else if (action === 'remettre') this.remettre.emit(piece);
    else this.transferer.emit(piece);
  }

  protected toggleMenuStock(event: Event, id: number): void {
    event.stopPropagation();
    this.menuOuvert.set(null);
    this.menuStock.set(this.menuStock() === id ? null : id);
  }

  @HostListener('document:click')
  protected fermerMenu(): void {
    this.menuStock.set(null);
    this.menuOuvert.set(null);
  }

  @HostListener('document:keydown.escape')
  protected fermerMenuClavier(): void {
    this.fermerMenu();
  }
}
