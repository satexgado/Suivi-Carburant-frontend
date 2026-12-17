import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../../../core/services/auth.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { isRefusal } from '../../../../core/utils/is-refusal.util';
import { DemandesService } from '../demandes.service';
import { DemandeMateriel } from '../../../../core/models/achats/demande-materiel.model';
import { DemandeNavState } from '../../../../core/models/ravitaillement/demande-nav-state.model';
import { DemandeDossierComponent } from './demande-dossier.component';

/**
 * « Dossier d'une demande » — the full-page host of the shared dossier component. Same top row as the fuel request's page:
 * breadcrumb (Demandes › the view it was opened from › the number) and, when opened from the list, « 4 sur 23 » with ↑/↓.
 */
@Component({
  selector: 'app-achats-demande-page',
  imports: [LoadErrorComponent, RouterLink, DemandeDossierComponent],
  template: `
    @if (demande(); as d) {
      <div class="top">
        <nav class="crumbs" aria-label="Fil d'Ariane">
          <a routerLink="/achats/demandes" class="crumbs__link">Demandes</a>
          @if (originLabel(); as origin) {
            <i class="fas fa-chevron-right crumbs__sep" aria-hidden="true"></i>
            <span class="crumbs__text">{{ origin }}</span>
          }
          <i class="fas fa-chevron-right crumbs__sep" aria-hidden="true"></i>
          <span class="crumbs__current mono" aria-current="page">{{ d.numero }}</span>
        </nav>

        @if (hasNavigation()) {
          <div class="pager" role="group" aria-label="Navigation dans la liste">
            <span class="pager__position" aria-live="polite">{{ positionLabel() }}</span>
            <button type="button" class="pager__btn" [disabled]="previousId() === null" aria-label="Demande précédente" title="Demande précédente" (click)="open(previousId())">
              <i class="fas fa-chevron-up" aria-hidden="true"></i>
            </button>
            <button type="button" class="pager__btn" [disabled]="nextId() === null" aria-label="Demande suivante" title="Demande suivante" (click)="open(nextId())">
              <i class="fas fa-chevron-down" aria-hidden="true"></i>
            </button>
          </div>
        }
      </div>
      @if (justCreated() && canCreate()) {
        <a routerLink="/achats/demandes/nouvelle" class="btn btn--secondary another"><i class="fas fa-plus" aria-hidden="true"></i> Saisir une autre demande</a>
      }
      <app-demande-dossier [demande]="d" [page]="true" (changed)="demande.set($event)" />
    } @else if (panne()) {
      <app-load-error title="Impossible de charger la demande" (retry)="recharger()" />
    } @else if (failed()) {
      <a class="back text-sm" routerLink="/achats/demandes"><i class="fas fa-arrow-left"></i> Toutes les demandes</a>
      <p class="text-sm">Cette demande est introuvable ou vous n'y avez pas accès.</p>
    } @else {
      <p class="text-sm">Chargement…</p>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
      max-width: 1280px;
    }
    .back {
      color: var(--color-text-secondary);
      text-decoration: none;
      width: fit-content;
      &:hover {
        text-decoration: underline;
      }
    }

    .another {
      width: fit-content;
    }

    // Same look as the top row of the fuel request's page.
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      flex-wrap: wrap;
    }
    .crumbs {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
    .crumbs__link {
      color: var(--color-accent);
      font-weight: var(--font-weight-semibold);
      text-decoration: none;
      &:hover {
        text-decoration: underline;
      }
    }
    .crumbs__sep {
      font-size: var(--text-2xs);
      color: var(--color-text-tertiary);
    }
    .crumbs__current {
      color: var(--color-text-primary);
      font-weight: var(--font-weight-semibold);
    }
    .pager {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .pager__position {
      margin-right: var(--space-2);
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
      font-variant-numeric: tabular-nums;
    }
    .pager__btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      color: var(--color-text-primary);
      cursor: pointer;
      &:hover:not(:disabled) {
        background: var(--color-sunken);
      }
      &:disabled {
        opacity: 0.4;
        cursor: not-allowed;
      }
      &:focus-visible {
        outline: none;
        box-shadow: var(--shadow-focus-thin);
      }
    }
  `,
})
export class DemandePageComponent implements OnInit {
  private readonly auth = inject(AuthService);
  /** Arrived from the « Nouvelle demande » form: offer to enter the next one (same as the fuel request's page). */
  protected readonly justCreated = signal(history.state?.justCreated === true);
  protected readonly canCreate = computed(() => this.auth.hasPermission(Permission.MaterielDemander));
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(DemandesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly demande = signal<DemandeMateriel | null>(null);
  protected readonly failed = signal(false);
  /** The loading failed for another reason than « not found / not allowed ». */
  protected readonly panne = signal(false);
  /** The view of the list this request was opened from (« Toutes », « En attente »…), second step of the breadcrumb. */
  protected readonly originLabel = signal<string | null>(null);

  private navState: DemandeNavState | undefined;
  private readonly navIds = signal<number[]>([]);
  private readonly navTotal = signal(0);
  private readonly navLimit = signal(0);
  private readonly currentId = signal(0);
  private readonly navIndex = computed(() => this.navIds().indexOf(this.currentId()));
  protected readonly hasNavigation = computed(() => this.navIndex() >= 0);
  protected readonly previousId = computed(() => (this.navIndex() > 0 ? this.navIds()[this.navIndex() - 1] : null));
  protected readonly nextId = computed(() => (this.navIndex() >= 0 && this.navIndex() < this.navIds().length - 1 ? this.navIds()[this.navIndex() + 1] : null));
  protected readonly positionLabel = computed(() => {
    const total = this.navTotal();
    return `${this.navIndex() + 1} sur ${total}${total > this.navLimit() ? '+' : ''}`;
  });

  ngOnInit(): void {
    const state = history.state as DemandeNavState | undefined;
    if (state?.from === 'achats-demandes') {
      this.navState = state;
      this.originLabel.set(state.label && state.label !== 'Demandes' ? state.label : null);
      // The ordered ids of the list the user came from — loaded once; ↑/↓ keep the same state.
      if (state.query) {
        this.service
          .ids(state.query)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (context) => {
              this.navIds.set(context.ids);
              this.navTotal.set(context.total);
              this.navLimit.set(context.limit);
            },
            error: () => undefined, // navigation is a convenience: no counter, no arrows
          });
      }
    }

    // paramMap (not snapshot): ↑/↓ navigates request → request and reuses this component instance.
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id') ?? '';
      this.currentId.set(Number(id));
      this.demande.set(null);
      this.recharger();
    });
  }

  protected recharger(): void {
    this.failed.set(false);
    this.panne.set(false);
    this.service.get(String(this.currentId())).subscribe({
      next: (d) => this.demande.set(d),
      error: (e) => (isRefusal(e) ? this.failed : this.panne).set(true),
    });
  }

  protected open(id: number | null): void {
    if (id === null) return;
    this.router.navigate(['/achats/demandes', id], { state: this.navState });
  }
}
