import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TransfertDrawerComponent, initials } from './transfert-drawer.component';
import { MaterielService } from '../materiel.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Materiel, StockLigne } from '../../../../core/models/achats/materiel.model';

const piece = (id: number, over: Partial<Materiel> = {}) =>
  ({ id, code: `MAT-${id}`, libelle: 'Soudeuse', etatLabel: 'Moyen', mouvementEnAttente: null, can: { transferer: true }, ...over }) as unknown as Materiel;
const STOCK = { id: 8, libelle: 'Câble FTP', unite: 'bobine', quantite: 3 } as StockLigne;

describe('TransfertDrawerComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;

  function build(pieces: Materiel[], stocks: StockLigne[], initialPiece: number | null = null) {
    service = {
      destinataires: vi.fn(() => of({ data: [{ id: 7, name: 'Cheikh Ba', role: 'Technicien' }] })),
      transfererLot: vi.fn(() => of({ data: [] })),
      retournerAuStock: vi.fn(() => of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MaterielService, useValue: service },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(TransfertDrawerComponent);
    fixture.componentRef.setInput('pieces', pieces);
    fixture.componentRef.setInput('stocks', stocks);
    fixture.componentRef.setInput('initialPiece', initialPiece);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Record<string, any>;
  }

  it('builds the initials of the avatar', () => {
    expect(initials('Cheikh Ba')).toBe('CB');
    expect(initials('  awa  ')).toBe('A');
  });

  it('ticks the item the panel was opened from, and lists only what can leave', () => {
    const c = build([piece(1), piece(2, { mouvementEnAttente: { id: 5 } as never }), piece(3, { can: { transferer: false } as never })], [], 1);

    expect(c['availablePieces']().map((p: Materiel) => p.id)).toEqual([1]);
    expect(c['selectedPieces']().has(1)).toBe(true);
  });

  it('needs at least one item, a recipient and a valid quantity — the reason is optional', () => {
    const c = build([piece(1)], [STOCK], 1);
    expect(c['valid']()).toBe(false); // no recipient yet

    c['choose']({ id: 7, name: 'Cheikh Ba', role: 'Technicien' });
    expect(c['valid']()).toBe(true);

    c['setQuantite'](8, '5'); // ticks the stock but asks for more than the 3 held
    expect(c['valid']()).toBe(false);
    c['setQuantite'](8, '2');
    expect(c['valid']()).toBe(true);
  });

  it('sends every ticked item to the recipient in one request, the departure photos once', () => {
    const c = build([piece(1), piece(2)], [STOCK], 1);
    c['togglePiece'](2);
    c['setQuantite'](8, '2');
    c['choose']({ id: 7, name: 'Cheikh Ba' });

    c['submit']();

    const body = service['transfererLot'].mock.calls[0]![0] as FormData;
    expect(body.get('vers_user_id')).toBe('7');
    expect(body.get('motif')).toBeNull();
    expect(body.get('items[0][materiel_id]')).toBe('1');
    expect(body.get('items[1][materiel_id]')).toBe('2');
    expect(body.get('items[2][stock_id]')).toBe('8');
    expect(body.get('items[2][quantite]')).toBe('2');
  });

  it('a return to the stock needs no recipient and goes item by item', () => {
    const c = build([piece(1), piece(2)], [], 1);
    c['togglePiece'](2);
    c['cible'].set('stock');
    expect(c['valid']()).toBe(true);

    c['submit']();

    expect(service['retournerAuStock']).toHaveBeenCalledTimes(2);
    expect(service['transfererLot']).not.toHaveBeenCalled();
  });
});
