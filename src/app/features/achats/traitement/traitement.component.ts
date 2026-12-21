import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { DemandesService } from '../demandes/demandes.service';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { FileTraitement, TraitementCompteurs, Urgence, URGENCE_LABELS } from '../../../core/models/achats/demande-materiel.model';
import { DsFilterPopoverComponent } from '../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state/empty-state.component';
import { ParDemandeComponent } from './par-demande/par-demande.component';
import { ParFileComponent } from './par-file/par-file.component';

export interface Queue {
  key: FileTraitement;
  label: string;
  /** What the step is about, under the name in « Par file ». */
  hint: string;
  icon: string;
  permission: Permission;
  empty: string;
}

export const QUEUES: Queue[] = [
  { key: 'a_estimer', label: 'À estimer', hint: 'Chiffrer chaque article', icon: 'fa-calculator', permission: Permission.MaterielEstimer, empty: 'Aucune demande n’attend d’estimation de prix.' },
  { key: 'a_valider', label: 'À valider', hint: 'Décider du besoin ou du prix', icon: 'fa-gavel', permission: Permission.MaterielValider, empty: 'Aucune demande n’attend votre décision.' },
  { key: 'a_approvisionner', label: 'À approvisionner', hint: 'Commander au prix réel', icon: 'fa-shopping-cart', permission: Permission.MaterielApprovisionner, empty: 'Aucune demande validée n’attend d’être commandée.' },
  { key: 'a_livrer', label: 'À livrer', hint: 'Réceptionner, puis clôturer', icon: 'fa-truck', permission: Permission.MaterielApprovisionner, empty: 'Aucune livraison en cours.' },
];

export type TraitementMode = 'file' | 'demande';
const MODE_KEY = 'achats.traitement.mode';

/**
 * « Traitement » — what waits for the caller, in two ways: « Par demande » (one table of every request waiting on them, a summary on
 * the right) and « Par file » (one queue at a time, the action form on the right, « … et suivante » to chain). The choice is
 * remembered. Only the queues the caller's permissions open are shown.
 */
@Component({
  selector: 'app-achats-traitement',
  imports: [FormsModule, RouterLink, DsFilterPopoverComponent, EmptyStateComponent, ParDemandeComponent, ParFileComponent],
  templateUrl: './traitement.component.html',
  styleUrl: './traitement.component.scss',
})
export class TraitementComponent implements OnInit {
  private readonly service = inject(DemandesService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly queues = QUEUES.filter((q) => this.auth.hasPermission(q.permission));
  protected readonly canCreate = this.auth.hasPermission(Permission.MaterielDemander);
  protected readonly urgences: Urgence[] = ['normale', 'urgente', 'bloquant'];
  protected readonly urgenceLabels = URGENCE_LABELS;

  protected readonly mode = signal<TraitementMode>(this.storedMode());
  protected readonly counts = signal<TraitementCompteurs>({ files: {}, total: 0 });
  protected readonly search = signal('');
  protected readonly sort = signal<'asc' | 'desc' | 'urgence'>('urgence');
  protected readonly urgence = signal<Urgence | ''>('');
  protected readonly projet = signal<number | ''>('');
  protected readonly projets = signal<{ id: number; nom: string }[]>([]);
  protected readonly filtersCount = computed(() => (this.urgence() ? 1 : 0) + (this.projet() ? 1 : 0));
  /** Set by « Par demande » to open « Par file » straight on a request. */
  protected readonly focus = signal<{ queue: FileTraitement; id: number } | null>(null);

  /** Narrow screens: a request (or the form of a queue) is open full screen, so the toolbar steps aside. */
  protected readonly detailOpen = signal(false);

  private readonly typed$ = new Subject<string>();

  constructor() {
    this.typed$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((value) => this.search.set(value));
  }

  ngOnInit(): void {
    if (this.queues.length) this.refreshCounts();
  }

  protected refreshCounts(): void {
    this.service.compteurs().subscribe({
      next: (c) => {
        this.counts.set(c);
        this.service.traitementCount.set(c.total);
      },
      error: () => undefined,
    });
  }

  protected setMode(mode: TraitementMode): void {
    this.mode.set(mode);
    this.detailOpen.set(false);
    this.focus.set(null);
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* private mode: the choice just is not remembered */
    }
  }

  protected onType(value: string): void {
    this.typed$.next(value.trim());
  }

  protected resetFilters(): void {
    this.urgence.set('');
    this.projet.set('');
  }

  private setModeKeepingFocus(mode: TraitementMode): void {
    this.mode.set(mode);
    this.detailOpen.set(false);
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* see setMode */
    }
  }

  /** « Par file » the first time; afterwards the mode the user used last (a stored value of another kind falls back to « Par file »). */
  private storedMode(): TraitementMode {
    try {
      return localStorage.getItem(MODE_KEY) === 'demande' ? 'demande' : 'file';
    } catch {
      return 'file';
    }
  }
}
