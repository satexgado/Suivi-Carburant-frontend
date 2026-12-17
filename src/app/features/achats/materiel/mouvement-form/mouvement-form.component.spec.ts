import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MouvementFormComponent } from './mouvement-form.component';
import { MaterielService } from '../materiel.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Materiel, StockLigne } from '../../../../core/models/achats/materiel.model';

const PIECE = { id: 4, libelle: 'Perceuse' } as Materiel;
const STOCK = { id: 8, libelle: 'Câble FTP', unite: 'bobine', quantite: 3.5 } as StockLigne;

describe('MouvementFormComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;

  function build(mode: 'remise' | 'transfert' | 'retour', inputs: { materiel?: Materiel; stock?: StockLigne }) {
    service = {
      destinataires: vi.fn(() => of({ data: [{ id: 7, name: 'Awa' }] })),
      remettre: vi.fn(() => of({})),
      transferer: vi.fn(() => of({})),
      retournerAuStock: vi.fn(() => of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MaterielService, useValue: service },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(MouvementFormComponent);
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('materiel', inputs.materiel ?? null);
    fixture.componentRef.setInput('stock', inputs.stock ?? null);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Record<string, any>;
  }

  it('a hand-over needs a recipient and sends the piece', () => {
    const c = build('remise', { materiel: PIECE });
    expect(c['valid']()).toBe(false);
    c['versId'].set(7);
    expect(c['valid']()).toBe(true);

    c['submit']();

    expect(service['remettre']).toHaveBeenCalledWith({ materiel_id: 4, vers_user_id: 7, note: null });
  });

  it('a transfer also needs a reason', () => {
    const c = build('transfert', { materiel: PIECE });
    c['versId'].set(7);
    expect(c['valid']()).toBe(false);
    c['motif'].set('Changement de chantier');
    expect(c['valid']()).toBe(true);

    c['submit']();

    expect(service['transferer']).toHaveBeenCalledWith({ materiel_id: 4, vers_user_id: 7, motif: 'Changement de chantier' });
  });

  it('a quantity cannot exceed what is available', () => {
    const c = build('retour', { stock: STOCK });
    c['quantite'].set('4');
    expect(c['valid']()).toBe(false);
    c['quantite'].set('0');
    expect(c['valid']()).toBe(false);
    c['quantite'].set('1.5');
    expect(c['valid']()).toBe(true);

    c['submit']();

    expect(service['retournerAuStock']).toHaveBeenCalledWith({ stock_id: 8, quantite: 1.5, note: null });
    expect(service['destinataires']).not.toHaveBeenCalled(); // a return needs nobody to answer
  });
});
