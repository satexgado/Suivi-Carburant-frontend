import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiError } from '../../../core/models/common/api-response.model';
import { HelpPanelService } from '../../../core/services/help-panel.service';
import { MessagerieService } from '../../../core/services/messagerie.service';
import { ModalShellComponent } from '../../../shared/ui/modal-shell/modal-shell.component';

/** « Poser une question »: writes to the accounts with full access, in the asker's own help discussion (Messages). */
@Component({
  selector: 'app-help-question',
  imports: [FormsModule, ModalShellComponent],
  template: `
    <app-modal-shell [open]="contexte() !== null" title="Poser une question" compact (closed)="fermer()">
      @if (envoyee(); as id) {
        <div class="hq" role="status">
          <p class="hq__ok"><i class="fas fa-check-circle" aria-hidden="true"></i> Question envoyée</p>
          <p class="hq__aide">La réponse arrivera dans Messages.</p>
          <div class="hq__actions">
            <button type="button" class="btn btn--secondary" (click)="voir(id)">Voir la discussion</button>
            <button type="button" class="btn btn--primary" (click)="fermer()">Terminé</button>
          </div>
        </div>
      } @else {
        <form class="hq" (ngSubmit)="envoyer()">
          <p class="hq__aide">Elle arrive dans Messages, chez les administrateurs de l’application.</p>
          @if (contexte()?.sujet; as s) { <p class="hq__sujet"><i class="fas fa-question-circle" aria-hidden="true"></i> À propos de : <strong>{{ s }}</strong></p> }
          <div class="field">
            <label for="hq-texte">Votre question</label>
            <textarea id="hq-texte" name="texte" class="input" rows="5" [maxlength]="max" [ngModel]="texte()" (ngModelChange)="texte.set($event)" placeholder="Dites ce que vous voulez faire et où vous bloquez." cdkFocusInitial></textarea>
          </div>
          @if (erreur(); as e) { <p class="hq__erreur" role="alert">{{ e }}</p> }
          <div class="hq__actions">
            <button type="button" class="btn btn--secondary" (click)="fermer()">Annuler</button>
            <button type="submit" class="btn btn--primary" [disabled]="!pret()">{{ envoi() ? 'Envoi…' : 'Envoyer la question' }}</button>
          </div>
        </form>
      }
    </app-modal-shell>
  `,
  styles: `
    .hq { display: flex; flex-direction: column; gap: var(--space-4); p { margin: 0; } textarea { width: 100%; resize: vertical; min-height: 120px; } }
    .hq__aide { color: var(--color-text-secondary); font-size: var(--text-sm); }
    .hq__sujet { padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); background: var(--color-accent-tint); font-size: var(--text-sm); i { color: var(--color-accent); } }
    .hq__ok { font-weight: var(--font-weight-semibold); color: var(--color-success-text); }
    .hq__erreur { color: var(--color-danger-text); font-size: var(--text-sm); }
    .hq__actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: var(--space-2); }
  `,
})
export class HelpQuestionComponent {
  private readonly panneau = inject(HelpPanelService);
  private readonly messagerie = inject(MessagerieService);
  private readonly router = inject(Router);

  protected readonly contexte = this.panneau.question;
  protected readonly texte = signal('');
  protected readonly envoi = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly envoyee = signal<number | null>(null);
  /** The server takes 4,000 characters, the « À propos de » line included. */
  protected readonly max = 3800;
  protected readonly pret = computed(() => this.texte().trim() !== '' && !this.envoi());

  constructor() {
    // Asked again: a sent question leaves the place to a new one; an unsent text is still there.
    effect(() => {
      if (this.contexte() === null) return;
      untracked(() => {
        this.erreur.set(null);
        if (this.envoyee() !== null) {
          this.envoyee.set(null);
          this.texte.set('');
        }
      });
    });
  }

  protected envoyer(): void {
    if (!this.pret()) return;
    const sujet = this.contexte()?.sujet;
    this.envoi.set(true);
    this.erreur.set(null);
    this.messagerie.demanderDeLAide((sujet ? `À propos de « ${sujet} » :\n` : '') + this.texte().trim()).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.envoyee.set(r.id);
      },
      error: (e: ApiError) => {
        this.envoi.set(false);
        this.erreur.set(e.message || 'La question n’a pas pu être envoyée. Réessayez.');
      },
    });
  }

  protected voir(id: number): void {
    this.fermer();
    void this.router.navigate(['/messages'], { queryParams: { c: id } });
  }

  protected fermer(): void {
    this.panneau.question.set(null);
  }
}
