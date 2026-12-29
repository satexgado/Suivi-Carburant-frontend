import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError } from '../../core/models/common/api-response.model';
import { AuthService } from '../../core/services/auth.service';
import { UnsavedGuardDirective } from '../../core/unsaved/unsaved-guard.directive';

type Champ = 'actuel' | 'nouveau' | 'confirmation';

const CHAMPS: { cle: Champ; libelle: string; autocomplete: string }[] = [
  { cle: 'actuel', libelle: 'Mot de passe actuel', autocomplete: 'current-password' },
  { cle: 'nouveau', libelle: 'Nouveau mot de passe', autocomplete: 'new-password' },
  { cle: 'confirmation', libelle: 'Retapez le nouveau', autocomplete: 'new-password' },
];

/** The body of the « Changer le mot de passe » panel. A refusal is written under the field it is about. */
@Component({
  selector: 'app-password-form',
  imports: [FormsModule, UnsavedGuardDirective],
  template: `
    <form class="pf" appUnsavedGuard (ngSubmit)="envoyer()">
      <div class="pf__corps">
        @for (c of champs; track c.cle) {
          <div class="field">
            <label [for]="'pf-' + c.cle">{{ c.libelle }}</label>
            <div class="pf__saisie">
              <input
                [id]="'pf-' + c.cle"
                [name]="c.cle"
                [type]="visible()[c.cle] ? 'text' : 'password'"
                class="input"
                [autocomplete]="c.autocomplete"
                [attr.cdkFocusInitial]="c.cle === 'actuel' ? '' : null"
                [ngModel]="valeurs()[c.cle]"
                (ngModelChange)="saisir(c.cle, $event)"
                [attr.aria-invalid]="erreurs()[c.cle] ? true : null"
                [attr.aria-describedby]="erreurs()[c.cle] ? 'pf-err-' + c.cle : c.cle === 'actuel' ? null : 'pf-regles'"
              />
              <button type="button" class="pf__oeil" [attr.aria-pressed]="!!visible()[c.cle]" [attr.aria-label]="'Afficher : ' + c.libelle.toLowerCase()" (click)="basculer(c.cle)">
                <i class="fas" [class.fa-eye]="!visible()[c.cle]" [class.fa-eye-slash]="visible()[c.cle]" aria-hidden="true"></i>
              </button>
            </div>
            @if (erreurs()[c.cle]; as e) { <span class="field-error" role="alert" [id]="'pf-err-' + c.cle">{{ e }}</span> }
          </div>
        }
        <ul class="pf__regles" id="pf-regles">
          @for (r of regles(); track r.texte) {
            <li [class.pf__regle--ok]="r.ok">
              <i class="fas" [class.fa-check]="r.ok" [class.fa-minus]="!r.ok" aria-hidden="true"></i>{{ r.texte }}<span class="sr-only">{{ r.ok ? ' : oui' : ' : pas encore' }}</span>
            </li>
          }
        </ul>
        @if (erreur(); as e) { <p class="pf__erreur" role="alert">{{ e }}</p> }
      </div>
      <div class="pf__pied">
        <button type="button" class="btn btn--secondary" (click)="annule.emit()">Annuler</button>
        <button type="submit" class="btn btn--primary" [disabled]="envoi()">{{ envoi() ? 'Enregistrement…' : 'Changer le mot de passe' }}</button>
      </div>
    </form>
  `,
  styles: `
    :host { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .pf { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    .pf__corps { flex: 1; overflow-y: auto; padding: var(--space-5); display: flex; flex-direction: column; gap: var(--space-4); .field { margin: 0; } }
    .pf__saisie { position: relative; .input { width: 100%; height: 44px; padding-right: 48px; } }
    .pf__oeil { position: absolute; top: 0; right: 0; width: 44px; height: 44px; border: 0; border-radius: var(--radius-md); background: none; color: var(--color-text-secondary); cursor: pointer; &:focus-visible { outline: none; box-shadow: var(--shadow-focus-inset); } }
    .pf__regles { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-2); font-size: var(--text-sm); color: var(--color-text-secondary); li { display: flex; align-items: center; gap: var(--space-2); } i { width: 16px; text-align: center; } }
    .pf__regle--ok { color: var(--color-success-text); }
    .pf__erreur { margin: 0; font-size: var(--text-sm); color: var(--color-danger-text); }
    .pf__pied { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: var(--space-2); padding: var(--space-4) var(--space-5); border-top: 1px solid var(--color-border); }
  `,
})
export class PasswordFormComponent {
  readonly annule = output<void>();
  readonly change = output<void>();

  private readonly auth = inject(AuthService);

  protected readonly champs = CHAMPS;
  protected readonly valeurs = signal<Record<Champ, string>>({ actuel: '', nouveau: '', confirmation: '' });
  protected readonly visible = signal<Partial<Record<Champ, boolean>>>({});
  protected readonly erreurs = signal<Partial<Record<Champ, string>>>({});
  protected readonly erreur = signal<string | null>(null);
  protected readonly envoi = signal(false);

  protected readonly regles = computed(() => {
    const { nouveau, confirmation } = this.valeurs();
    return [
      { texte: 'Au moins 8 caractères', ok: nouveau.length >= 8 },
      { texte: 'Les deux saisies sont identiques', ok: nouveau !== '' && nouveau === confirmation },
    ];
  });

  protected saisir(champ: Champ, valeur: string): void {
    this.valeurs.update((v) => ({ ...v, [champ]: valeur }));
    this.erreurs.update((e) => ({ ...e, [champ]: undefined }));
    this.erreur.set(null);
  }

  protected basculer(champ: Champ): void {
    this.visible.update((v) => ({ ...v, [champ]: !v[champ] }));
  }

  protected envoyer(): void {
    if (this.envoi()) return;
    const { actuel, nouveau, confirmation } = this.valeurs();
    const erreurs: Partial<Record<Champ, string>> = {};
    if (!actuel) erreurs.actuel = 'Tapez votre mot de passe actuel.';
    if (nouveau.length < 8) erreurs.nouveau = 'Il faut au moins 8 caractères.';
    else if (nouveau !== confirmation) erreurs.confirmation = 'Les deux saisies sont différentes.';
    this.erreurs.set(erreurs);
    this.erreur.set(null);
    if (Object.keys(erreurs).length) return;

    this.envoi.set(true);
    this.auth.updateProfile({ currentPassword: actuel, password: nouveau, password_confirmation: confirmation }).subscribe({
      next: () => this.change.emit(),
      error: (e: ApiError) => {
        this.envoi.set(false);
        const v = e.validationErrors;
        if (v?.['currentPassword']) this.erreurs.set({ actuel: 'Ce n’est pas votre mot de passe actuel.' });
        else if (v?.['password']) this.erreurs.set({ nouveau: v['password'][0] });
        else this.erreur.set(e.message || 'Le mot de passe n’a pas pu être changé. Réessayez.');
      },
    });
  }
}
