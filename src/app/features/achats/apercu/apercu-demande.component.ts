import { Component, OnInit, inject, input, signal } from '@angular/core';
import { DemandeMateriel } from '../../../core/models/achats/demande-materiel.model';
import { DemandeDossierComponent } from '../demandes/dossier/demande-dossier.component';
import { DemandesService } from '../demandes/demandes.service';
import { ApercuService } from './apercu.service';

/** The request dossier inside the side panel: same content and actions as its page. */
@Component({
  selector: 'app-apercu-demande',
  imports: [DemandeDossierComponent],
  template: `
    @if (demande(); as d) {
      <app-demande-dossier [demande]="d" (changed)="changee($event)" />
    } @else if (echec()) {
      <p class="text-sm">Cette demande est introuvable ou vous n'y avez pas accès.</p>
    } @else {
      <p class="text-sm">Chargement…</p>
    }
  `,
  styles: ':host { display: flex; flex-direction: column; gap: var(--space-4); }',
})
export class ApercuDemandeComponent implements OnInit {
  private readonly service = inject(DemandesService);
  private readonly apercu = inject(ApercuService);

  readonly demandeId = input.required<number>();
  protected readonly demande = signal<DemandeMateriel | null>(null);
  protected readonly echec = signal(false);

  ngOnInit(): void {
    this.service.get(String(this.demandeId())).subscribe({
      next: (d) => this.demande.set(d),
      error: () => this.echec.set(true),
    });
  }

  protected changee(d: DemandeMateriel): void {
    this.demande.set(d);
    this.apercu.signalerChangement();
  }
}
