import { Component, DestroyRef, OnInit, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { Carte, SUJET_LABELS, SujetType } from '../../../core/models/messagerie.model';
import { MessagerieService } from '../../../core/services/messagerie.service';
import { ICONES_SUJET } from '../messagerie.util';

/** « Quel élément ? »: the kind, a search, and the elements this person may open (the server filters). Shared by the new-discussion form and the composer. */
@Component({
  selector: 'app-element-picker',
  imports: [FormsModule, DsBadgeComponent],
  template: `
    <div class="ep__kinds" role="group" aria-label="Type d’élément">
      @for (k of kinds(); track k) {
        <button type="button" class="ep__kind" [class.ep__kind--on]="kind() === k" [attr.aria-pressed]="kind() === k" (click)="choisirType(k)">
          <i class="fas" [class]="icones[k]" aria-hidden="true"></i>{{ labels[k] }}
        </button>
      }
    </div>
    <input
      type="search"
      class="input ep__search"
      [placeholder]="placeholder()"
      aria-label="Rechercher un élément"
      [ngModel]="q()"
      (ngModelChange)="q.set($event); recherche$.next($event)"
    />
    <ul class="ep__list" aria-label="Éléments proposés">
      @for (e of resultats(); track e.type + e.id) {
        <li>
          <button type="button" class="ep__item" [class.ep__item--on]="selectionId() === e.id && selectionType() === e.type" (click)="chosen.emit(e)">
            <span class="ep__text">
              <strong>{{ e.titre }}</strong>
              <span class="ep__sub">{{ e.detail }}</span>
            </span>
            @if (e.statut) {
              <ds-badge [variant]="e.statut.variant">{{ e.statut.label }}</ds-badge>
            }
          </button>
        </li>
      } @empty {
        <li class="ep__empty">{{ chargement() ? 'Recherche…' : 'Aucun élément que vous puissiez ouvrir ne correspond.' }}</li>
      }
    </ul>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--space-2); min-height: 0; }
    .ep__kinds { display: flex; flex-wrap: wrap; gap: var(--space-1-5); }
    .ep__kind { display: inline-flex; align-items: center; gap: var(--space-1-5); min-height: 32px; padding: 0 var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-full); background: var(--color-surface); color: var(--color-text-secondary); font-size: var(--text-xs); cursor: pointer; }
    .ep__kind--on { background: var(--color-accent); border-color: var(--color-accent); color: var(--color-on-accent); }
    .ep__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-1); max-height: 220px; overflow-y: auto; }
    .ep__item { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); width: 100%; min-height: 48px; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); text-align: left; cursor: pointer; color: var(--color-text-primary); font-size: var(--text-sm); }
    .ep__item:hover, .ep__item--on { border-color: var(--color-accent); background: var(--color-accent-tint); }
    .ep__text { display: flex; flex-direction: column; min-width: 0; }
    .ep__sub { color: var(--color-text-secondary); font-size: var(--text-xs); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ep__empty { padding: var(--space-3); color: var(--color-text-secondary); font-size: var(--text-sm); }
  `,
})
export class ElementPickerComponent implements OnInit {
  private readonly service = inject(MessagerieService);
  private readonly destroyRef = inject(DestroyRef);

  readonly selectionType = input<SujetType | null>(null);
  readonly selectionId = input<number | null>(null);
  readonly chosen = output<Carte>();

  protected readonly kinds = computed<SujetType[]>(() => this.service.typesElements() ?? []);
  protected readonly labels = SUJET_LABELS;
  protected readonly icones = ICONES_SUJET;
  protected readonly kind = signal<SujetType>('demande_carburant');
  protected readonly q = signal('');
  protected readonly resultats = signal<Carte[]>([]);
  protected readonly chargement = signal(true);
  protected readonly recherche$ = new Subject<string>();

  protected placeholder = () => {
    return { demande_carburant: 'Matricule…', demande_achat: 'Numéro ou objet…', materiel: 'Code ou nom de la pièce…', vehicule: 'Immatriculation…' }[this.kind()];
  };

  constructor() {
    // The kinds come from the server (only the modules this account may open); the first one is searched as soon as they are known.
    effect(() => {
      const kinds = this.kinds();
      if (!kinds.length) return;
      untracked(() => {
        if (!kinds.includes(this.kind())) this.kind.set(kinds[0]);
        this.charger();
      });
    });
  }

  ngOnInit(): void {
    this.service.chargerTypesElements();
    this.recherche$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((q) => {
          this.chargement.set(true);
          return this.service.elements(this.kind(), q);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (r) => {
          this.resultats.set(r.elements);
          this.chargement.set(false);
        },
        error: () => this.chargement.set(false),
      });
  }

  protected choisirType(k: SujetType): void {
    this.kind.set(k);
    this.charger();
  }

  private charger(): void {
    this.chargement.set(true);
    this.service.elements(this.kind(), this.q()).subscribe({
      next: (r) => {
        this.resultats.set(r.elements);
        this.chargement.set(false);
      },
      error: () => this.chargement.set(false),
    });
  }
}
