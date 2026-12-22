import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { EtatSujet, SujetType } from '../../../core/models/messagerie.model';
import { MessagerieService } from '../../../core/services/messagerie.service';
import { ThreadComponent } from '../thread/thread.component';

/**
 * « Discussion » button + right drawer for an element's page (a request, a piece…): the thread about that element, without leaving the page.
 * Opening the drawer opens (or joins) the one discussion of that element — the server dedupes it.
 */
@Component({
  selector: 'app-discussion-drawer',
  imports: [RouterLink, PreviewDrawerComponent, ThreadComponent],
  template: `
    <button type="button" class="btn btn--secondary dd__btn" (click)="ouvrir()">
      <i class="fas fa-comments" aria-hidden="true"></i> Discussion
      @if (etat().total > 0) { <span class="dd__count" [attr.aria-label]="etat().total + ' messages'">{{ etat().total }}</span> }
    </button>
    <app-preview-drawer [open]="ouvert()" title="Discussion" [fill]="true" (closed)="fermer()">
      <div class="dd__body">
        <div class="dd__sub">
          <span>Visible par toute personne qui peut ouvrir {{ sujetType() === 'demande_achat' ? 'cette demande' : 'cet élément' }}</span>
          @if (conversationId() !== null) { <a [routerLink]="['/messages']" [queryParams]="{ c: conversationId() }">Ouvrir dans Messages</a> }
        </div>
        @if (conversationId() !== null) {
          <app-thread [conversationId]="conversationId()" [compact]="true" (sent)="rafraichir()" />
        } @else if (erreur()) {
          <p class="dd__vide">La discussion n’a pas pu être ouverte.</p>
        } @else {
          <p class="dd__vide">Chargement…</p>
        }
      </div>
    </app-preview-drawer>
  `,
  styles: `
    :host { display: inline-flex; }
    .dd__btn { display: inline-flex; align-items: center; gap: var(--space-2); }
    .dd__count { min-width: 20px; height: 20px; padding: 0 6px; border-radius: var(--radius-full); background: var(--color-accent); color: var(--color-on-accent); font-size: var(--text-xs); display: inline-flex; align-items: center; justify-content: center; }
    .dd__body { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .dd__sub { display: flex; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; padding: var(--space-2) var(--space-4); border-bottom: 1px solid var(--color-border); color: var(--color-text-secondary); font-size: var(--text-xs); a { color: var(--color-accent); font-weight: var(--font-weight-semibold); } }
    .dd__vide { margin: auto; color: var(--color-text-secondary); font-size: var(--text-sm); }
  `,
})
export class DiscussionDrawerComponent {
  private readonly service = inject(MessagerieService);

  readonly sujetType = input.required<SujetType>();
  readonly sujetId = input.required<number>();

  protected readonly etat = signal<EtatSujet>({ id: null, total: 0, nonLus: 0 });
  protected readonly ouvert = signal(false);
  protected readonly conversationId = signal<number | null>(null);
  protected readonly erreur = signal(false);

  constructor() {
    // Another element (the page moved to the next request): start again from its own discussion.
    effect(() => {
      this.sujetType();
      this.sujetId();
      untracked(() => {
        this.ouvert.set(false);
        this.conversationId.set(null);
        this.rafraichir();
      });
    });
  }

  protected rafraichir(): void {
    this.service.sujet(this.sujetType(), this.sujetId()).subscribe({ next: (e) => this.etat.set(e), error: () => {} });
  }

  protected ouvrir(): void {
    this.ouvert.set(true);
    this.erreur.set(false);
    this.service.ouvrir({ type: 'sujet', sujetType: this.sujetType(), sujetId: this.sujetId() }).subscribe({
      next: (r) => this.conversationId.set(r.id),
      error: () => this.erreur.set(true),
    });
  }

  protected fermer(): void {
    this.ouvert.set(false);
    this.rafraichir();
    this.service.refreshNonLus();
  }
}
