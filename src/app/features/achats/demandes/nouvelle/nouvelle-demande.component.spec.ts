import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { NouvelleDemandeComponent } from './nouvelle-demande.component';
import { DemandesService } from '../demandes.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { DemandeOptions } from '../../../../core/models/achats/demande-materiel.model';

const OPTIONS: DemandeOptions = {
  projets: [{ id: 1, nom: 'Expresso' }, { id: 2, nom: 'Wave' }],
  sites: [{ id: 4, nom: 'Thiès', region: 'Thiès' }],
  articles: [{ id: 7, code: 'OUT-0007', nom: 'Perceuse 18 V', categorie: 'Outillage', unite: 'pièce', modeSuivi: 'unite' }],
  unites: ['pièce', 'bobine'],
  urgences: ['normale', 'urgente', 'bloquant'],
};

describe('NouvelleDemandeComponent', () => {
  let service: { options: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };

  function build() {
    localStorage.removeItem('achats.demande.recentArticles');
    service = { options: vi.fn(() => of(OPTIONS)), create: vi.fn(() => of({ id: 12, numero: 'DM-2026-0012' })) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DemandesService, useValue: service },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(NouvelleDemandeComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Record<string, any>;
  }

  it('starts with no line; adding an article gives it a real, unique key', () => {
    const c = build();
    expect(c['lignes']().length).toBe(0);
    c['addFree']('Marteau');
    c['addFree']('Pince');
    const keys = c['lignes']().map((l: { key: number }) => l.key);
    expect(keys.every((k: number) => Number.isFinite(k))).toBe(true);
    expect(new Set(keys).size).toBe(2);
    c['patchLigne'](keys[0], { quantite: '2' });
    expect(c['lignes']()[0]).toMatchObject({ libelle: 'Marteau', quantite: '2', articleId: null });
  });

  it('is invalid until a project, a justification and a named line with a quantity are given', () => {
    const c = build();
    expect(c['valid']()).toBe(false);
    c['projetId'].set(1);
    c['justification'].set('Chantier de Thiès');
    expect(c['missing']()).toEqual(['le site de livraison', 'au moins un article']);
    c['siteId'].set(4);
    expect(c['valid']()).toBe(false); // no article yet
    expect(c['missing']()).toEqual(['au moins un article']);
    c['addFree']('Marteau');
    expect(c['valid']()).toBe(true);
    expect(c['missing']()).toEqual([]);
    c['patchLigne'](c['lignes']()[0].key, { quantite: '0' });
    expect(c['valid']()).toBe(false);
    expect(c['missing']()).toEqual(['les quantités']);
  });

  it('a catalogue article fills the name, the unit and the tracking mode, and is remembered as recent', () => {
    const c = build();
    c['addArticle'](OPTIONS.articles[0]);
    expect(c['lignes']()[0]).toMatchObject({ articleId: 7, libelle: 'Perceuse 18 V', unite: 'pièce', modeSuivi: 'unite' });
    expect(JSON.parse(localStorage.getItem('achats.demande.recentArticles') ?? '[]')).toEqual([7]);
    c['removeLigne'](c['lignes']()[0].key);
    expect(c['recentArticles']().map((a: { id: number }) => a.id)).toEqual([7]);
    expect(c['recentsLabel']()).toBe('Récents :');
  });

  it('offers the catalogue as quick adds when there is no history yet', () => {
    const c = build();
    expect(c['recentArticles']().map((a: { id: number }) => a.id)).toEqual([7]);
    expect(c['recentsLabel']()).toBe('Catalogue :');
  });

  it('previews a line photo and replaces it, revoking the old object URL', () => {
    const c = build();
    const create = vi.fn(() => 'blob:preview');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    c['addFree']('Échelle');
    const key = c['lignes']()[0].key;
    c['patchLigne'](key, { photo: new File(['a'], 'a.png', { type: 'image/png' }) });
    c['openPreview'](key);
    expect(c['previewTarget']()).toEqual({ kind: 'ligne', key });
    expect(c['previewUrl']()).toBe('blob:preview');
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [new File(['b'], 'b.png', { type: 'image/png' })], configurable: true });
    c['onReplace']({ target: input } as unknown as Event);
    expect(c['lignes']()[0].photo?.name).toBe('b.png');
    expect(c['previewTarget']()).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:preview');
    // The same for an attached image: the picked file takes its place in the list.
    c['piecesJointes'].set([new File(['x'], 'devis.png', { type: 'image/png' })]);
    c['openPiece'](0);
    expect(c['previewTarget']()).toEqual({ kind: 'piece', index: 0 });
    Object.defineProperty(input, 'files', { value: [new File(['y'], 'devis2.png', { type: 'image/png' })], configurable: true });
    c['onReplace']({ target: input } as unknown as Event);
    expect(c['piecesJointes']().map((f: File) => f.name)).toEqual(['devis2.png']);
    vi.unstubAllGlobals();
  });

  it('searches the catalogue by name, code or category, and offers a new article unless the name is exact', () => {
    const c = build();
    c['query'].set('perceuse');
    expect(c['suggestions']().map((a: { id: number }) => a.id)).toEqual([7]);
    expect(c['canCreateFree']()).toBe(true);
    c['query'].set('perceuse 18 v');
    expect(c['canCreateFree']()).toBe(false);
    c['onSearchEnter'](new Event('keydown'));
    expect(c['lignes']()[0].articleId).toBe(7);
    expect(c['query']()).toBe('');
    c['query'].set('Échelle');
    c['onSearchEnter'](new Event('keydown'));
    expect(c['lignes']()[1]).toMatchObject({ articleId: null, libelle: 'Échelle' });
  });

  it('counts the pieces followed one by one, not the quantities', () => {
    const c = build();
    c['addArticle'](OPTIONS.articles[0]);
    c['patchLigne'](c['lignes']()[0].key, { quantite: '2' });
    c['addFree']('Câble');
    c['patchLigne'](c['lignes']()[1].key, { quantite: '3', modeSuivi: 'quantite' });
    expect(c['nbPieces']()).toBe(2);
  });

  it('sends a multipart body with the lines (catalogue by id, free ones by name) and no price, then opens the file', () => {
    const c = build();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    c['projetId'].set(1);
    c['siteId'].set(4);
    c['urgence'].set('urgente');
    c['justification'].set(' Outils volés ');
    c['addArticle'](OPTIONS.articles[0]);
    c['patchLigne'](c['lignes']()[0].key, { quantite: '2' });
    c['addFree']('Câble FTP');
    c['patchLigne'](c['lignes']()[1].key, { quantite: '3', unite: 'bobine', modeSuivi: 'quantite' });

    c['submit']();

    const body: FormData = service.create.mock.calls[0][0];
    expect(body.get('projetId')).toBe('1');
    expect(body.get('siteId')).toBe('4');
    expect(body.get('urgence')).toBe('urgente');
    expect(body.get('justification')).toBe('Outils volés');
    expect(body.get('lignes[0][articleId]')).toBe('7');
    expect(body.get('lignes[0][libelle]')).toBeNull();
    expect(body.get('lignes[1][libelle]')).toBe('Câble FTP');
    expect(body.get('lignes[1][modeSuivi]')).toBe('quantite');
    expect([...body.keys()].some((k) => /prix|price|montant/i.test(k))).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/achats/demandes', 12]);
  });

  it('does not send an invalid form', () => {
    const c = build();
    c['submit']();
    expect(service.create).not.toHaveBeenCalled();
  });
});
