import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DemandeCarburantService } from './demande-carburant.service';
import { DemandeCarburantPayload } from '../../../core/models/ravitaillement/demande-carburant.model';

const PAYLOAD: DemandeCarburantPayload = {
  date: '2026-11-13',
  matricule: 'DK 000 AA',
  chauffeur: 'Chauffeur Test',
  regionId: 1,
  siteId: 2,
  projetId: 3,
  motif: 'Mission',
  kmAvant: 1200,
  montant: 5000,
};

describe('DemandeCarburantService — modification', () => {
  let service: DemandeCarburantService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DemandeCarburantService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the creation as a multipart POST, without any method override', () => {
    service.createOne({ ...PAYLOAD, photoCompteur: new File(['x'], 'c.jpg') }).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/demandes-carburant'));
    const body = request.request.body as FormData;
    expect(request.request.method).toBe('POST');
    expect(body.get('matricule')).toBe('DK 000 AA');
    expect(body.get('montant')).toBe('5000');
    expect(body.has('_method')).toBe(false);
    expect((body.get('photoCompteur') as File).name).toBe('c.jpg');
  });

  it('sends the modification as the same multipart body, a POST spoofed as PUT, on the demande\'s own URL', () => {
    service.updateOne(42, { ...PAYLOAD, siteNom: 'Nouveau site' }).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/demandes-carburant/42'));
    const body = request.request.body as FormData;
    expect(request.request.method).toBe('POST');
    expect(body.get('_method')).toBe('PUT');
    expect(body.get('kmAvant')).toBe('1200');
    expect(body.get('siteNom')).toBe('Nouveau site');
    expect(body.has('photoCompteur')).toBe(false);
  });

  it('carries the moment the form was opened on, so the server can refuse a stale save', () => {
    service.updateOne(42, PAYLOAD, '2026-11-13T10:00:00.000000Z').subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/demandes-carburant/42'));
    expect(request.request.headers.get('If-Unmodified-Since')).toBe('2026-11-13T10:00:00.000000Z');
  });

  it('sends no guard header when it was not given one', () => {
    service.updateOne(42, PAYLOAD).subscribe();

    expect(http.expectOne((r) => r.url.endsWith('/demandes-carburant/42')).request.headers.has('If-Unmodified-Since')).toBe(false);
  });

  it('sends only the replaced photos and documents', () => {
    service.updateOne(42, { ...PAYLOAD, photoFacture: new File(['x'], 'f.jpg'), documents: [{ documentTypeId: 7, file: new File(['y'], 'd.pdf') }] }).subscribe();

    const body = http.expectOne((r) => r.url.endsWith('/demandes-carburant/42')).request.body as FormData;
    expect((body.get('photoFacture') as File).name).toBe('f.jpg');
    expect((body.get('documents[7]') as File).name).toBe('d.pdf');
    expect(body.has('photoCompteur')).toBe(false);
  });

  it('asks the anomaly preview to leave the demande being modified out of its own history', () => {
    service.previewAnomalies({ date: '2026-11-13', matricule: 'DK 000 AA', kmAvant: 1200, montant: 5000, excludeDemandeId: 42 }).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/demandes-carburant/preview-anomalies'));
    expect(request.request.body).toMatchObject({ excludeDemandeId: 42 });
  });
});
