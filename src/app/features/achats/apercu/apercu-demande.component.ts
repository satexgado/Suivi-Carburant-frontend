import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { isRefusal } from '../../../core/utils/is-refusal.util';
import { DemandeMateriel } from '../../../core/models/achats/demande-materiel.model';
import { DemandeDossierComponent } from '../demandes/dossier/demande-dossier.component';
import { DemandesService } from '../demandes/demandes.service';
import { ApercuService } from './apercu.service';

/** The request dossier inside the side panel: same content and actions as its page. */
@Component({
  selector: 'app-apercu-demande',
  imports: [LoadErrorComponent, DemandeDossierComponent],
  template: `
    @if (demande(); as d) {
      <app-demande-dossier [demande]="d" (changed)="changee($event)" />
      @if (action(); as a) {
        <div class="apercu-action">
          <button type="button" class="btn btn--primary" (click)="dossier()?.ouvrirAction(a.cle)">{{ a.label }}</button>
        </div>
      }
    } @else if (panne()) {
      <app-load-error title="Impossible de charger la demande" (retry)="charger()" />
    } @else if (echec()) {
      <p class="text-sm">Cette demande est introuvable ou vous n'y avez pas accès.</p>
    } @else {
      <p class="text-sm">Chargement…</p>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--space-4); }
    // Sticks to the bottom of the panel: the dossier's own button is far below.
    .apercu-action { position: sticky; bottom: calc(-1 * var(--space-4)); z-index: 1; display: flex; justify-content: flex-end; margin: 0 calc(-1 * var(--space-4)) calc(-1 * var(--space-4)); padding: var(--space-3) var(--space-4); border-top: 1px solid var(--color-border); background: var(--color-surface); }
  `,
})
export class ApercuDemandeComponent implements OnInit {
  private readonly service = inject(DemandesService);
  private readonly apercu = inject(ApercuService);

  readonly demandeId = input.required<number>();
  protected readonly demande = signal<DemandeMateriel | null>(null);
  protected readonly echec = signal(false);
  protected readonly panne = signal(false);
  protected readonly dossier = viewChild(DemandeDossierComponent);

  /** The one thing this person is expected to do next; the server decides who may (`can`). */
  protected readonly action = computed(() => {
    const can = this.demande()?.can;
    if (!can) return null;
    if (can.decideBesoin) return { cle: 'besoin' as const, label: 'Décider du besoin' };
    if (can.estimer) return { cle: 'estimation' as const, label: 'Estimer les prix' };
    if (can.decidePrix) return { cle: 'prix' as const, label: 'Décider du prix' };
    if (can.approvisionner) return { cle: 'livraison' as const, label: 'Enregistrer une livraison' };
    return null;
  });

  ngOnInit(): void {
    this.charger();
  }

  protected charger(): void {
    this.echec.set(false);
    this.panne.set(false);
    this.service.get(String(this.demandeId())).subscribe({
      next: (d) => this.demande.set(d),
      error: (e) => (isRefusal(e) ? this.echec : this.panne).set(true),
    });
  }

  protected changee(d: DemandeMateriel): void {
    this.demande.set(d);
    this.apercu.signalerChangement();
  }
}
