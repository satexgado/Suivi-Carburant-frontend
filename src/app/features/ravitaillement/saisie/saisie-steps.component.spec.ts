import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SaisieComponent } from './saisie.component';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';

const REFERENCE = {
  regions: [{ id: 1, nom: 'Dakar' }],
  sitesByRegion: { 1: [{ id: 2, nom: 'Plateau' }] },
  motifs: [{ id: 1, nom: 'Mission' }],
  projets: [{ id: 3, nom: 'Projet' }],
  documentTypesDynamiques: [],
  photosFixes: { photo_compteur: { obligatoire: true, actif: true }, photo_facture: { obligatoire: true, actif: true } },
  plafondMontant: 300,
  consoMaxFallback: 20,
  prixLitreEssence: 800,
  prixLitreGasoil: 800,
};

interface StepsView {
  currentStep(): number;
  nextStep(): void;
  stepViews(): { label: string; state: string }[];
  progressRemaining(): number;
  previewAlerts(): { type: string }[];
  previewPhotoTodos(): string[];
  previewAnomalies: { set(v: unknown[]): void };
  form: { controls: Record<string, { setValue(v: unknown): void; touched: boolean }> };
}

describe('SaisieComponent — steps and control panel (design critique DC-01, DC-07, DC-08)', () => {
  let fixture: ComponentFixture<SaisieComponent>;
  let http: HttpTestingController;
  let view: StepsView;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
        { provide: AuthService, useValue: { hasPermission: (p: string) => p === 'ravitaillement:write', hasAnyPermission: (ps: string[]) => ps.includes('ravitaillement:write'), isFullAccess: false, currentUser: { id: 1 }, clearSession: () => {} } },
        { provide: NotificationService, useValue: { error: vi.fn(), success: vi.fn() } },
        { provide: RavitaillementBadgeService, useValue: { refreshPending: vi.fn(), refreshAnomalies: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SaisieComponent);
    view = fixture.componentInstance as unknown as StepsView;
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/ravitaillement/reference-data')).flush(REFERENCE);
    await settle();
  });

  afterEach(() => http.match(() => true));

  it('stays on the step and shows its errors when « Suivant » is pressed with required fields empty', () => {
    expect(view.currentStep()).toBe(0);

    view.nextStep();

    expect(view.currentStep()).toBe(0);
    expect(view.form.controls['matricule'].touched).toBe(true);
    expect(view.stepViews()[0].state).toBe('current');
  });

  it('only marks a passed step « done » when its required fields are really filled', () => {
    for (const [name, value] of Object.entries({ matricule: 'DK 000 AA', typeCarburant: 'essence', chauffeur: 'Chauffeur', regionId: 1, siteId: 2, projetId: 3, motif: 'Mission' })) {
      view.form.controls[name].setValue(value);
    }

    view.nextStep();
    expect(view.currentStep()).toBe(1);
    expect(view.stepViews()[0].state).toBe('done');

    // The user goes back and empties a required field: the step is no longer « done ».
    view.form.controls['motif'].setValue('');
    view.nextStep();
    expect(view.currentStep()).toBe(1);
    expect(view.stepViews()[0].state).toBe('upcoming');
  });

  it('counts what is left to do, not what was pre-filled', () => {
    // date (default) only: matricule, type, chauffeur, région, site, projet, motif, km, montant + 2 photos are missing
    expect(view.progressRemaining()).toBeGreaterThanOrEqual(10);
  });

  it('keeps the mission and empties the vehicle, readings and photos for the next fill of a series', () => {
    const c = fixture.componentInstance as unknown as { startNextOfSeries(kept: object): void; form: { getRawValue(): Record<string, unknown>; dirty: boolean }; photoCompteurControl: { value: unknown } };

    c.startNextOfSeries({ date: '2026-12-21', chauffeur: 'Chauffeur', regionId: 1, siteId: 2, projetId: 3, motif: 'Mission' });

    expect(c.form.getRawValue()).toMatchObject({ date: '2026-12-21', chauffeur: 'Chauffeur', siteId: 2, projetId: 3, motif: 'Mission', matricule: '', kmAvant: null, montant: null });
    expect(c.photoCompteurControl.value).toBeNull();
    expect(c.form.dirty).toBe(false);
  });

  it('lists a missing photo as a to-do, not as an anomaly', () => {
    view.previewAnomalies.set([
      { type: 'km_regression', severite: 'haute', label: 'Kilométrage en régression', description: '' },
      { type: 'missing_invoice', severite: 'moyenne', label: 'Facture manquante', description: '' },
      { type: 'missing_odometer_photo', severite: 'moyenne', label: 'Photo du compteur manquante', description: '' },
    ]);

    expect(view.previewAlerts().map((a) => a.type)).toEqual(['km_regression']);
    expect(view.previewPhotoTodos()).toEqual(['la photo de la facture', 'la photo du compteur']);
  });
});
