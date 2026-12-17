import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { FournisseursComponent } from './fournisseurs.component';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';

registerLocaleData(localeFr);

const FOURNISSEUR = {
  id: 1,
  nom: 'Sécurité Plus',
  contact: 'M. Diallo',
  telephone: '77 000 00 00',
  actif: true,
  categories: [{ id: 2, nom: 'Protection' }],
  commandes: 9,
  delaiMoyen: 4,
};

async function build(permissions: Permission[], row: Record<string, unknown>) {
  TestBed.configureTestingModule({
    imports: [FournisseursComponent],
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([])),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: { hasPermission: (p: Permission) => permissions.includes(p) } },
    ],
  });
  const fixture = TestBed.createComponent(FournisseursComponent);
  const http = TestBed.inject(HttpTestingController);
  fixture.detectChanges();
  await new Promise((r) => setTimeout(r, 5));
  http.expectOne((r) => r.url.endsWith('/achats/fournisseurs') && r.params.get('statut') === 'tous').flush({ data: [row], categories: [{ id: 2, nom: 'Protection' }] });
  fixture.detectChanges();
  await fixture.whenStable();
  return { root: fixture.nativeElement as HTMLElement, fixture, http };
}

describe('FournisseursComponent', () => {
  it('shows the amounts, the gap and the editing to who holds the rights', async () => {
    const { root } = await build([Permission.MaterielPrix, Permission.MaterielCatalogue], { ...FOURNISSEUR, montant: 1240000, ecart: 11.4 });

    const text = root.textContent!.replace(/\s/g, ' ');
    expect(text).toContain('Montant (FCFA)');
    expect(text).toContain('1 240 000');
    expect(text).toContain('+11,4 %');
    expect(text).toContain('4 j');
    expect(root.querySelector('.ds-badge--danger')).toBeTruthy();
    expect(text).toContain('Modifier');
    expect(text).toContain('Nouveau fournisseur');
  });

  it('has neither amount column nor writing without the rights', async () => {
    const { root } = await build([], FOURNISSEUR);

    expect(root.textContent).not.toContain('Montant');
    expect(root.textContent).not.toContain('Écart');
    expect(root.textContent).not.toContain('Modifier');
    expect(root.textContent).not.toContain('Nouveau fournisseur');
    expect(root.textContent).toContain('Sécurité Plus');
  });

  it('refuses an empty name without calling the server', async () => {
    const { root, fixture, http } = await build([Permission.MaterielCatalogue], FOURNISSEUR);

    [...root.querySelectorAll('button')].find((b) => b.textContent!.includes('Nouveau'))!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(root.textContent).toContain('Le nom est obligatoire.');
    http.expectNone((r) => r.method === 'POST');
  });

  it('selects every category, then none', async () => {
    const { root, fixture } = await build([Permission.MaterielCatalogue], { ...FOURNISSEUR, categories: [] });
    const click = async (label: string) => {
      [...root.querySelectorAll('button')].find((b) => b.textContent!.includes(label))!.click();
      fixture.detectChanges();
      await fixture.whenStable();
    };

    await click('Nouveau');
    await click('Tout sélectionner');
    expect(root.querySelector('.fiche__count')!.textContent).toContain('1 sélectionnée');
    expect(root.querySelector('.fiche .chip')!.getAttribute('aria-pressed')).toBe('true');

    await click('Tout désélectionner');
    expect(root.querySelector('.fiche__count')!.textContent).toContain('Aucune sélectionnée');
  });

  it('opens the panels of a supplier from its figures', async () => {
    const { root, fixture, http } = await build([Permission.MaterielPrix], { ...FOURNISSEUR, montant: 1240000, ecart: 11.4 });

    root.querySelector<HTMLButtonElement>('button[title="Voir les commandes"]')!.click();
    http.expectOne((r) => r.url.endsWith('/achats/fournisseurs/1')).flush({
      fournisseur: { ...FOURNISSEUR },
      commandes: [{ demandeId: 8, numero: 'DM-1', date: '2026-12-16', lignes: [{ libelle: 'Casque', quantite: 8 }], livraison: { etat: 'livree', jours: 3, attendueLe: null } }],
      articles: [],
      justificatifs: [],
      infos: { depuis: null, premiereCommande: null, lignesEstimees: 0, lignesRetenues: 0, parMois: [] },
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const panneau = () => root.querySelector('.volet')!.textContent!.replace(/\s+/g, ' ');
    expect(root.textContent).toContain('Commandes · Sécurité Plus');
    expect(panneau()).toContain('Casque ×8');

    root.querySelector<HTMLButtonElement>('.lien-ligne')!.click();
    fixture.detectChanges();
    expect(panneau()).toContain('Toutes les commandes');
    expect(panneau()).toContain('DM-1');
  });
});
