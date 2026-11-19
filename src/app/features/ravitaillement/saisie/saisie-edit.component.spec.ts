import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { SaisieComponent } from './saisie.component';
import { AuthService } from '../../../core/services/auth.service';
import { errorInterceptor } from '../../../core/interceptors/error.interceptor';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';

const REFERENCE = {
  regions: [{ id: 1, nom: 'Dakar' }],
  sitesByRegion: { 1: [{ id: 2, nom: 'Plateau' }] },
  motifs: [{ id: 1, nom: 'Mission' }],
  projets: [{ id: 3, nom: 'Mission' }],
  documentTypesDynamiques: [],
  photosFixes: { photo_compteur: { obligatoire: true, actif: true }, photo_facture: { obligatoire: true, actif: true } },
  plafondMontant: 300,
  consoMaxFallback: 20,
  prixLitreEssence: 800,
  prixLitreGasoil: 800,
};

const DEMANDE = {
  id: 5,
  date: '2026-11-12',
  matricule: 'DK 000 AA',
  chauffeur: 'Chauffeur Test',
  regionId: 1,
  region: 'Dakar',
  siteId: 2,
  site: 'Plateau',
  projetId: 3,
  motif: 'Mission',
  kmAvant: 1000,
  montant: 5000,
  typeCarburant: 'essence',
  statut: 'en_attente',
  photoCompteurFichierId: 11,
  photoFactureFichierId: 12,
  documents: [],
  canEdit: true,
  createdBy: 1,
  updatedAt: '2026-11-13T09:00:00.000000Z',
} as unknown as DemandeCarburant;

interface SaisieView {
  form: { getRawValue(): Record<string, unknown>; controls: { montant: { setValue(v: number): void } } };
  isEditing: boolean;
  editConflict(): string | null;
  editingDemande(): DemandeCarburant | null;
  submit(): void;
  buildPreviewRequest(): { subscribe(next: () => void): void };
}

describe('SaisieComponent — modification of an existing demande', () => {
  let fixture: ComponentFixture<SaisieComponent>;
  let http: HttpTestingController;
  let router: Router;
  let root: HTMLElement;
  let view: SaisieView;
  let notifications: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const find = (suffix: string, method = 'GET'): TestRequest[] => http.match((r) => r.url.endsWith(suffix) && r.method === method);
  const demandeRequest = (): TestRequest => http.expectOne((r) => r.url.endsWith('/demandes-carburant/5') && r.method === 'GET');

  async function open(demande: Partial<DemandeCarburant> = {}) {
    fixture = TestBed.createComponent(SaisieComponent);
    root = fixture.nativeElement;
    view = fixture.componentInstance as unknown as SaisieView;
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/ravitaillement/reference-data')).flush(REFERENCE);
    demandeRequest().flush({ ...DEMANDE, ...demande });
    await settle();
  }

  beforeEach(() => {
    // jsdom has no matchMedia: a wide screen, so the form renders as one page (not the mobile steps).
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    notifications = { error: vi.fn(), success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        // The real error interceptor: it turns a failure into an ApiError and toasts the server's sentence once.
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '5' }) } } },
        // A write-only account: no vehicle / chauffeur lookups, so the form only talks about the demande itself.
        { provide: AuthService, useValue: { hasPermission: (p: string) => p === 'ravitaillement:write', hasAnyPermission: (ps: string[]) => ps.includes('ravitaillement:write'), isFullAccess: false, currentUser: { id: 1 }, clearSession: () => {} } },
        { provide: NotificationService, useValue: notifications },
        { provide: RavitaillementBadgeService, useValue: { refreshPending: vi.fn(), refreshAnomalies: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => http.match(() => true));

  it('is the Saisie form pre-filled with the demande, titled « Modifier la demande », with no draft and no « last demande » defaults', async () => {
    await open();

    expect(view.isEditing).toBe(true);
    expect(root.querySelector('h1')!.textContent).toContain('Modifier la demande');
    expect(view.form.getRawValue()).toMatchObject({ date: '2026-11-12', matricule: 'DK 000 AA', chauffeur: 'Chauffeur Test', regionId: 1, siteId: 2, projetId: 3, motif: 'Mission', kmAvant: 1000, montant: 5000, typeCarburant: 'essence' });
    expect(root.querySelector('app-draft-recovery-banner')).toBeNull();
    expect(root.querySelector('button[type=submit]')!.textContent).toContain('Enregistrer les modifications');
    // « the user's own last demande » (a context request with neither matricule nor chauffeur) is not asked for.
    expect(find('/demandes-carburant/context').filter((r) => !r.request.params.has('matricule') && !r.request.params.has('chauffeur'))).toHaveLength(0);
  });

  it('says who may modify it and what is traced', async () => {
    await open();

    expect(root.querySelector('.edit-banner')!.textContent).toContain('en attente de validation');
    expect(root.querySelector('.edit-banner')!.textContent).toContain('responsables en sont prévenus');
  });

  it('tells an administrator editing a decided demande that its statut does not change and the author is told', async () => {
    await open({ statut: 'validé' as never });

    expect(root.querySelector('.edit-banner')!.textContent).toContain('déjà validée');
    expect(root.querySelector('.edit-banner')!.textContent).toContain('statut ne change pas');
  });

  it('keeps the photos already attached: they count as given, and the form says so', async () => {
    await open();

    expect(root.querySelectorAll('.attachment-note')).toHaveLength(2);
    expect(root.textContent).toContain('conservée sauf si vous en choisissez une nouvelle');
  });

  it('sends a demande the user may no longer modify back to its page, with a message', async () => {
    await open({ canEdit: false });

    expect(notifications.error).toHaveBeenCalledWith('Cette demande ne peut plus être modifiée.');
    expect(router.navigate).toHaveBeenCalledWith(['/demandes', 5]);
    expect(view.editingDemande()).toBeNull();
  });

  it('saves the modification on the demande, guarded by the moment the form was opened on, then returns to the demande', async () => {
    await open();
    view.form.controls.montant.setValue(7000);

    view.submit();

    const [save] = find('/demandes-carburant/5', 'POST');
    expect(save).toBeDefined();
    const body = save.request.body as FormData;
    expect(body.get('_method')).toBe('PUT');
    expect(body.get('montant')).toBe('7000');
    expect(body.get('kmAvant')).toBe('1000');
    expect(body.has('photoCompteur')).toBe(false);
    expect(save.request.headers.get('If-Unmodified-Since')).toBe('2026-11-13T09:00:00.000000Z');

    save.flush({ ...DEMANDE, montant: 7000 });
    await settle();
    expect(notifications.success).toHaveBeenCalledWith('Demande modifiée.');
    expect(router.navigate).toHaveBeenCalledWith(['/demandes', 5]);
  });

  it('still blocks a save when a required photo is neither attached nor chosen', async () => {
    await open({ photoCompteurFichierId: undefined });

    view.submit();

    expect(find('/demandes-carburant/5', 'POST')).toHaveLength(0);
    await settle();
    expect(root.textContent).toContain('Photo du compteur requise');
  });

  it('shows a conflict — the demande changed meanwhile — with the server\'s sentence and a way to reload it, and adds no toast of its own', async () => {
    await open();
    view.submit();
    find('/demandes-carburant/5', 'POST')[0].flush({ message: "Cette demande a été modifié par quelqu'un d'autre entre-temps. Rechargez la page avant de réessayer." }, { status: 409, statusText: 'Conflict' });
    await settle();

    expect(view.editConflict()).toContain("quelqu'un d'autre");
    expect(root.querySelector('.redo-banner')!.textContent).toContain('Recharger la demande');
    expect(notifications.error).toHaveBeenCalledTimes(1);
    expect(notifications.error).toHaveBeenCalledWith(expect.stringContaining("quelqu'un d'autre"));
    expect(router.navigate).not.toHaveBeenCalled();

    root.querySelector<HTMLButtonElement>('.redo-banner button')!.click();
    demandeRequest().flush({ ...DEMANDE, montant: 9000, updatedAt: '2026-11-13T09:30:00.000000Z' });
    await settle();
    expect(view.editConflict()).toBeNull();
    expect(view.form.getRawValue()['montant']).toBe(9000);
  });

  it('shows the same conflict when the demande was decided while the form was open', async () => {
    await open();
    view.submit();
    find('/demandes-carburant/5', 'POST')[0].flush({ message: 'Cette demande a déjà été traitée : elle ne peut plus être modifiée.' }, { status: 422, statusText: 'Unprocessable' });
    await settle();

    expect(view.editConflict()).toContain('déjà été traitée');
  });

  it('does not take a validation error of a field for a conflict', async () => {
    await open();
    view.submit();
    find('/demandes-carburant/5', 'POST')[0].flush({ message: 'x', errors: { montant: ['Le montant est invalide.'] } }, { status: 422, statusText: 'Unprocessable' });
    await settle();

    expect(view.editConflict()).toBeNull();
  });

  it('asks the anomaly preview to leave the demande itself out of its own history, and counts the stored photos', async () => {
    await open();

    view.buildPreviewRequest().subscribe(() => {});

    const [preview] = find('/demandes-carburant/preview-anomalies', 'POST');
    expect(preview.request.body).toMatchObject({ excludeDemandeId: 5, hasPhotoCompteur: true, hasPhotoFacture: true, kmAvant: 1000 });
  });

  it('says so, with a retry, when the demande cannot be loaded', async () => {
    fixture = TestBed.createComponent(SaisieComponent);
    root = fixture.nativeElement;
    view = fixture.componentInstance as unknown as SaisieView;
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/ravitaillement/reference-data')).flush(REFERENCE);
    demandeRequest().flush({ message: 'x' }, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.textContent).toContain("n'a pas pu être chargée");
    root.querySelector<HTMLButtonElement>('.redo-banner button')!.click();
    demandeRequest().flush(DEMANDE);
    await settle();
    expect(view.editingDemande()?.id).toBe(5);
  });
});
