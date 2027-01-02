import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { OnlineUsersComponent } from './online-users.component';
import { AuthService } from '../../services/auth.service';

const NOW = Date.now();
const ago = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();

const ANSWER = {
  windowSeconds: 120,
  count: 2,
  users: [
    { id: 1, name: 'Admin Carburant', role: 'admin', roleLabel: 'Administrateur', lastSeenAt: ago(2) },
    { id: 2, name: 'Awa Technicienne', role: 'technicien', roleLabel: 'Technicien', lastSeenAt: ago(75) },
  ],
};

describe('OnlineUsersComponent', () => {
  let fixture: ComponentFixture<OnlineUsersComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const listRequests = (): TestRequest[] => http.match((r) => r.url.endsWith('/admin/online-users'));
  const trigger = () => root.querySelector<HTMLButtonElement>('.online-users__trigger')!;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { currentUser: { id: 1 } } }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OnlineUsersComponent);
    root = fixture.nativeElement;
    await settle();
  });

  afterEach(() => http.match(() => true));

  it('shows a dash until the first answer (the count is unknown, not zero), then the figure', async () => {
    expect(root.querySelector('.online-users__count')!.textContent).toBe('–');
    expect(trigger().getAttribute('aria-label')).toBe('Utilisateurs en ligne');

    listRequests()[0].flush(ANSWER);
    await settle();

    expect(root.querySelector('.online-users__count')!.textContent).toBe('2');
    expect(trigger().getAttribute('aria-label')).toBe('2 en ligne (utilisateurs connectés)');
    expect(root.querySelector('.online-users__dot--off')).toBeNull();
  });

  it('speaks in the singular for one person', async () => {
    listRequests()[0].flush({ ...ANSWER, count: 1, users: [ANSWER.users[0]] });
    await settle();

    expect(trigger().getAttribute('aria-label')).toBe('1 en ligne (utilisateurs connectés)');
  });

  it('opens the list with name, role and how long ago, marks the viewer, and refreshes on opening', async () => {
    listRequests()[0].flush(ANSWER);
    await settle();

    trigger().click();
    await settle();

    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(listRequests()).toHaveLength(1);
    const rows = [...root.querySelectorAll('.online-users__item')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows[0]).toContain('Admin Carburant');
    expect(rows[0]).toContain('vous');
    expect(rows[0]).toContain('Administrateur');
    expect(rows[0]).toContain("à l'instant");
    expect(rows[1]).toContain('Awa Technicienne');
    expect(rows[1]).not.toContain('vous');
    expect(rows[1]).toContain('il y a 1 min');
  });

  it('closes on Escape and on a click outside', async () => {
    listRequests()[0].flush(ANSWER);
    await settle();
    trigger().click();
    await settle();
    expect(root.querySelector('.online-users__panel')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect(root.querySelector('.online-users__panel')).toBeNull();

    trigger().click();
    await settle();
    document.body.click();
    await settle();
    expect(root.querySelector('.online-users__panel')).toBeNull();
  });

  it('says so, with a retry, when the list cannot be loaded — without a toast', async () => {
    listRequests()[0].flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();
    expect(root.querySelector('.online-users__dot--off')).not.toBeNull();

    trigger().click();
    await settle();
    listRequests().forEach((r) => r.flush('boom', { status: 500, statusText: 'Server Error' }));
    await settle();
    expect(root.querySelector('.online-users__message')!.textContent).toContain("n'a pas pu être chargée");

    root.querySelector<HTMLButtonElement>('.online-users__message button')!.click();
    listRequests()[0].flush(ANSWER);
    await settle();
    expect(root.querySelectorAll('.online-users__item')).toHaveLength(2);
  });

  it('says nobody is online when the list is empty', async () => {
    listRequests()[0].flush({ windowSeconds: 120, count: 0, users: [] });
    await settle();
    trigger().click();
    await settle();
    listRequests().forEach((r) => r.flush({ windowSeconds: 120, count: 0, users: [] }));
    await settle();

    expect(root.querySelector('.online-users__message')!.textContent).toContain("Personne n'est en ligne");
  });
});
