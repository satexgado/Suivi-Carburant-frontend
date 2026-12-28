import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MaterielService } from '../materiel.service';
import { PiecesDrawerComponent } from './pieces-drawer.component';

const PIECE = { id: 7, code: 'MAT-2026-0007', etat: 'bon', etatLabel: 'Bon', detenteur: { id: 1, name: 'Awa' } };
const META = { current_page: 1, last_page: 1, per_page: 100, total: 1 };

function build(inventaire: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: MaterielService, useValue: { inventaire } }],
  });
  const fixture = TestBed.createComponent(PiecesDrawerComponent);
  return fixture;
}

describe('PiecesDrawerComponent', () => {
  it('asks the inventory with the filters of the line and lists the pieces', async () => {
    const inventaire = vi.fn(() => of({ data: [PIECE], stocks: [], projets: [], detenteurs: [], meta: META }));
    const fixture = build(inventaire);
    fixture.componentRef.setInput('filtres', { statut: 'en_service', projet_id: 3, article_id: 8 });
    fixture.componentRef.setInput('titre', 'Perceuse · Expresso');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(inventaire).toHaveBeenCalledWith({ statut: 'en_service', projet_id: 3, article_id: 8, per_page: 100 });
    expect(document.body.textContent).toContain('MAT-2026-0007');
    expect(document.body.textContent).toContain('Awa');
  });

  it('says when nothing matches, and does not call the server while closed', async () => {
    const inventaire = vi.fn(() => of({ data: [], stocks: [], projets: [], detenteurs: [], meta: { ...META, total: 0 } }));
    const fixture = build(inventaire);
    fixture.detectChanges();
    expect(inventaire).not.toHaveBeenCalled();
    fixture.componentRef.setInput('filtres', { projet_id: 3 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Aucune pièce');
  });

  it('offers a retry when the list cannot be loaded', async () => {
    const inventaire = vi.fn().mockReturnValueOnce(throwError(() => new Error('x'))).mockReturnValue(of({ data: [PIECE], stocks: [], projets: [], detenteurs: [], meta: META }));
    const fixture = build(inventaire);
    fixture.componentRef.setInput('filtres', { projet_id: 3 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('Impossible de charger');
    (fixture.componentInstance as unknown as { charger: (f: object) => void }).charger({ projet_id: 3 });
    fixture.detectChanges();
    expect(document.body.textContent).toContain('MAT-2026-0007');
  });
});
