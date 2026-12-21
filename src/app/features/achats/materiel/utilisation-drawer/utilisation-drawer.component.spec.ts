import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { uniteAccordee } from '../materiel.util';
import { UtilisationDrawerComponent } from './utilisation-drawer.component';
import { MaterielService } from '../materiel.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { StockLigne } from '../../../../core/models/achats/materiel.model';

const STOCK = { id: 7, libelle: 'Câble FTP Cat 6', unite: 'bobine', quantite: 3, projet: { id: 1, nom: 'Wave' }, detenteur: null, enStock: false } as unknown as StockLigne;

describe('UtilisationDrawerComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;

  function build() {
    service = { declarerUtilisation: vi.fn(() => of({})) };
    TestBed.configureTestingModule({
      providers: [
        { provide: MaterielService, useValue: service },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(UtilisationDrawerComponent);
    fixture.componentRef.setInput('stock', STOCK);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Record<string, any>;
  }

  it('agrees the unit with the quantity', () => {
    expect(uniteAccordee('bobine', 3)).toBe('bobines');
    expect(uniteAccordee('bobine', 1)).toBe('bobine');
    expect(uniteAccordee('pièces', 5)).toBe('pièces');
  });

  it('needs a place for a use and a description for a loss', () => {
    const c = build();
    expect(c['canSend']()).toBe(false);
    c['lieu'].set('Thiès');
    expect(c['canSend']()).toBe(true);
    c['type'].set('perte');
    expect(c['canSend']()).toBe(false);
    c['note'].set('Écrasée');
    expect(c['canSend']()).toBe(true);
  });

  it('refuses more than held and says what will be left', () => {
    const c = build();
    c['lieu'].set('Thiès');
    expect(c['restantLabel']()).toBe('Il vous restera 2 bobines');
    c['quantite'].set(4);
    expect(c['canSend']()).toBe(false);
    expect(c['restantLabel']()).toContain('Vous n’en avez que 3');
  });

  it('words the button after the quantity and the kind (feminine / masculine units)', () => {
    const c = build();
    expect(c['libelleBouton']()).toBe('Déclarer 1 bobine utilisée');
    c['type'].set('perte');
    c['quantite'].set(2);
    expect(c['libelleBouton']()).toBe('Déclarer 2 bobines perdues');
  });

  it('sends the declaration as a form', () => {
    const c = build();
    c['lieu'].set('Thiès — site Médina');
    c['send']();
    const body = service['declarerUtilisation'].mock.calls[0][0] as FormData;
    expect(body.get('stock_id')).toBe('7');
    expect(body.get('type')).toBe('utilisation');
    expect(body.get('lieu')).toBe('Thiès — site Médina');
    expect(body.get('quantite')).toBe('1');
  });
});
