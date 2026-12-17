import { Component, effect, inject, viewChild } from '@angular/core';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { FicheMaterielComponent } from '../materiel/fiche/fiche-materiel.component';
import { ApercuDemandeComponent } from './apercu-demande.component';
import { ApercuService } from './apercu.service';

/** The one side panel of the codes, mounted once in the back-office shell. */
@Component({
  selector: 'app-apercu-host',
  imports: [PreviewDrawerComponent, ApercuDemandeComponent, FicheMaterielComponent],
  template: `
    @if (apercu.courant(); as a) {
      <app-preview-drawer guard [open]="true" [title]="a.type === 'demande' ? 'Demande' : 'Matériel'" [wide]="true" [fill]="true" (closed)="apercu.fermer()">
        <div class="apercu__body">
          @for (c of [a]; track c.type + c.id) {
            @if (c.type === 'demande') {
              <app-apercu-demande [demandeId]="c.id" />
            } @else {
              <app-fiche-materiel [pieceId]="c.id" (changed)="apercu.signalerChangement()" (removed)="apercu.retour()" />
            }
          }
        </div>
        <footer class="apercu__foot">
          @if (apercu.retourPossible()) {
            <button type="button" class="btn btn--secondary apercu__retour" (click)="apercu.retour()"><i class="fas fa-arrow-left" aria-hidden="true"></i> Retour</button>
          }
          <button type="button" class="btn btn--secondary" (click)="apercu.fermer()">Fermer</button>
          <button type="button" class="btn btn--primary" (click)="apercu.ouvrirPage()">Ouvrir la page <i class="fas fa-arrow-right" aria-hidden="true"></i></button>
        </footer>
      </app-preview-drawer>
    }
  `,
  styles: `
    .apercu__body { flex: 1; min-height: 0; overflow: auto; padding: var(--space-4); }
    .apercu__foot { display: flex; justify-content: flex-end; gap: var(--space-2); padding: var(--space-3) var(--space-4); border-top: 1px solid var(--color-border); }
    .apercu__retour { margin-right: auto; }
  `,
})
export class ApercuHostComponent {
  protected readonly apercu = inject(ApercuService);
  private readonly panneau = viewChild(PreviewDrawerComponent);

  constructor() {
    effect(() => (this.apercu.saisie = this.panneau() ?? null));
  }
}
