import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { AuthService } from '../../../../core/services/auth.service';
import { FicheFournisseurComponent } from './fiche-fournisseur.component';

registerLocaleData(localeFr);

const FICHE = {
  fournisseur: { id: 1, nom: 'Sécurité Plus', contact: 'M. Diallo', telephone: '77 000 00 00', actif: true, categories: [{ id: 2, nom: 'Protection' }], commandes: 1, delaiMoyen: 3 },
  commandes: [{ demandeId: 8, numero: 'DM-2026-0008', date: '2026-12-16', lignes: [{ libelle: 'Casque', quantite: 8 }], livraison: { etat: 'livree', jours: 3, attendueLe: null } }],
  articles: [{ libelle: 'Casque', quantite: 8, date: '2026-12-16' }],
  infos: { depuis: '2026-03-03', premiereCommande: null, lignesEstimees: 1, lignesRetenues: 1, parMois: [{ mois: '2026-12', valeur: 1 }] },
};

const AVEC_PRIX = {
  ...FICHE,
  fournisseur: { ...FICHE.fournisseur, montant: 76000, ecart: 5.6 },
  commandes: [{ ...FICHE.commandes[0], total: 76000, bonCommande: 'BC-1', lignes: [{ libelle: 'Casque', quantite: 8, prixReel: 9500, prixEstime: 9000, ecart: 5.6 }], justificatifs: [] }],
  justificatifs: [{ id: 1, type: 'facture', typeLabel: 'Facture', numero: 'FA-1', date: '2026-12-16', fichierId: 4, nom: 'facture.pdf' }],
};

async function build(permissions: Permission[], data: unknown) {
  TestBed.configureTestingModule({
    imports: [FicheFournisseurComponent],
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([])),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '1' })) } },
      { provide: AuthService, useValue: { hasPermission: (p: Permission) => permissions.includes(p) } },
    ],
  });
  const fixture = TestBed.createComponent(FicheFournisseurComponent);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  http.expectOne((r) => r.url.endsWith('/achats/fournisseurs/1')).flush(data as object);
  const root = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const click = async (label: string) => {
    [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(label))!.click();
    await settle();
  };
  return { root, click, http, text: () => root.textContent!.replace(/\s+/g, ' ') };
}

describe('FicheFournisseurComponent', () => {
  it('shows the amounts, the documents and the editing to who holds the rights', async () => {
    const { click, text } = await build([Permission.MaterielPrix, Permission.MaterielCatalogue], AVEC_PRIX);

    expect(text()).toContain('+5,6 %');
    expect(text()).toContain('Livré en 3 j');
    expect(text()).toContain('Modifier la fiche');
    await click('Justificatifs');
    expect(text()).toContain('FA-1');
    expect(text()).toContain('Factures · 1');
  });

  it('has no amount, document card nor writing without the rights', async () => {
    const { click, text, http } = await build([], FICHE);

    expect(text()).not.toContain('Montant');
    expect(text()).not.toContain('Justificatifs');
    expect(text()).not.toContain('Modifier la fiche');
    await click('Informations de la fiche');
    expect(text()).not.toContain('Désactiver');
    expect(text()).toContain('Nombre de commandes');
    // The categories are only fetched for the edit form.
    http.expectNone((r) => r.url.endsWith('/achats/fournisseurs'));
  });
});
