import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DossierModificationsComponent } from './dossier-modifications.component';
import { DemandeCarburant, DemandeModification } from '../../../../core/models/ravitaillement/demande-carburant.model';

const demande = (modifications?: DemandeModification[]) => ({ id: 1, modifications }) as unknown as DemandeCarburant;

const MODIFICATIONS: DemandeModification[] = [
  {
    id: 2,
    at: '2026-11-13T10:30:00Z',
    userName: 'Administrateur',
    userId: 1,
    changes: [
      { field: 'montant', label: 'Montant (FCFA)', from: 100000, to: 120000 },
      { field: 'date', label: 'Date', from: '2026-11-01', to: '2026-11-02' },
    ],
  },
  { id: 1, at: '2026-11-12T08:00:00Z', userName: 'Awa', userId: 2, changes: [{ field: 'photo_compteur', label: 'Photo du compteur', from: null, to: 'compteur.jpg' }] },
];

describe('DossierModificationsComponent', () => {
  let fixture: ComponentFixture<DossierModificationsComponent>;
  let root: HTMLElement;

  const show = (value?: DemandeModification[]) => {
    fixture.componentRef.setInput('demande', demande(value));
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(DossierModificationsComponent);
    root = fixture.nativeElement;
  });

  it('shows nothing for a demande nobody has modified', () => {
    show(undefined);
    expect(root.querySelector('.modifications')).toBeNull();

    show([]);
    expect(root.querySelector('.modifications')).toBeNull();
  });

  it('lists who changed what and when, newest first, each field before → after', () => {
    show(MODIFICATIONS);

    const entries = [...root.querySelectorAll('.modification')];
    expect(entries).toHaveLength(2);
    expect(entries[0].querySelector('.modification__who')!.textContent).toBe('Administrateur');
    expect(entries[1].querySelector('.modification__who')!.textContent).toBe('Awa');
    const first = [...entries[0].querySelectorAll('.modification__changes li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(first[0]).toContain('Montant (FCFA)');
    expect(first[1]).toContain('Date');
  });

  it('writes a number the French way, a date as d/m/y, and an empty value as a dash', () => {
    show(MODIFICATIONS);
    const text = (index: number, cls: string) => root.querySelectorAll('.modification')[index].querySelectorAll(`.${cls}`);
    const plain = (value: string | null) => (value ?? '').replace(/\s/g, ' ');

    expect(plain(text(0, 'modification__from')[0].textContent)).toBe('100 000');
    expect(plain(text(0, 'modification__to')[0].textContent)).toBe('120 000');
    expect(text(0, 'modification__from')[1].textContent).toBe('01/11/2026');
    expect(text(0, 'modification__to')[1].textContent).toBe('02/11/2026');
    expect(text(1, 'modification__from')[0].textContent).toBe('—');
    expect(text(1, 'modification__to')[0].textContent).toBe('compteur.jpg');
  });
});
