import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import { User } from '../../core/models/auth/user.model';
import { AuthService } from '../../core/services/auth.service';
import { HelpPanelService } from '../../core/services/help-panel.service';
import { NotificationService } from '../../core/services/notification.service';
import { ProfileComponent } from './profile.component';

const compte = (over: Partial<User> = {}): User => ({
  id: 1, name: 'Awa Ndiaye', email: 'awa@exemple.test', username: 'awa', telephone: null, role: 'magasinier' as User['role'], roleLabel: 'Magasinier',
  permissions: ['vehicles:read'], isFullAccess: false, onboardingCompletedAt: null, workspacePreferences: null,
  equipes: [{ nom: 'Dakar', chef: 'Moussa Fall', estChef: false }, { nom: 'Thiès', chef: 'Awa Ndiaye', estChef: true }], ...over,
});

describe('ProfileComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ProfileComponent>;
  let erreurs: ReturnType<typeof vi.spyOn>;

  const el = () => fixture.nativeElement as HTMLElement;
  const texte = () => el().textContent!.replace(/\s+/g, ' ');
  const bouton = (libelle: string) => Array.from(el().querySelectorAll('button')).find((b) => b.textContent!.trim() === libelle)!;
  const stable = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const cliquer = async (libelle: string) => {
    bouton(libelle).click();
    await stable();
  };
  const taper = async (id: string, valeur: string) => {
    const champ = el().querySelector<HTMLInputElement>('#' + id)!;
    champ.value = valeur;
    champ.dispatchEvent(new Event('input'));
    await stable();
  };
  const afficher = async (user: User) => {
    TestBed.inject(AuthService).setCurrentUser(user);
    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    await stable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    erreurs = vi.spyOn(TestBed.inject(NotificationService), 'error');
  });
  afterEach(() => http.verify());

  it('starts with the person: name, role label, teams and their leader', async () => {
    await afficher(compte());
    expect(el().querySelector('h1')!.textContent).toBe('Awa Ndiaye');
    expect(el().querySelector('header')!.textContent).toContain('Magasinier');
    expect(texte()).toContain('Chef d’équipe : Moussa Fall');
    expect(texte()).toContain('Vous êtes chef d’équipe');
    expect(texte()).toContain('Non renseigné');
    expect(el().querySelector('input[type=password]')).toBeNull();
  });

  it('saves the name alone', async () => {
    await afficher(compte());
    await cliquer('Modifier');
    await taper('profil-nom', '  ');
    await cliquer('Enregistrer');
    expect(texte()).toContain('Le nom ne peut pas être vide.');
    await taper('profil-nom', 'Awa Diop');
    await cliquer('Enregistrer');
    const r = http.expectOne((x) => x.method === 'PATCH' && x.url.endsWith('/user'));
    expect(r.request.body).toEqual({ name: 'Awa Diop' });
    r.flush(compte({ name: 'Awa Diop' }));
    await stable();
    expect(el().querySelector('h1')!.textContent).toBe('Awa Diop');
    expect(el().querySelector('#profil-nom')).toBeNull();
  });

  it('writes a wrong current password under its field, with no second message', async () => {
    await afficher(compte());
    await cliquer('Changer');
    await taper('pf-actuel', 'faux');
    await taper('pf-nouveau', 'nouveau-mot');
    await taper('pf-confirmation', 'nouveau');
    await cliquer('Changer le mot de passe');
    expect(texte()).toContain('Les deux saisies sont différentes.');
    http.expectNone(() => true);

    await taper('pf-confirmation', 'nouveau-mot');
    await cliquer('Changer le mot de passe');
    const r = http.expectOne((x) => x.method === 'PATCH');
    expect(r.request.body).toEqual({ currentPassword: 'faux', password: 'nouveau-mot', password_confirmation: 'nouveau-mot' });
    r.flush({ message: 'x', errors: { currentPassword: ['Mot de passe actuel incorrect.'] } }, { status: 422, statusText: 'Unprocessable' });
    await stable();
    expect(el().querySelector('#pf-err-actuel')!.textContent).toBe('Ce n’est pas votre mot de passe actuel.');
    expect(erreurs).not.toHaveBeenCalled();
  });

  it('closes after a change and opens again on an empty form', async () => {
    await afficher(compte());
    await cliquer('Changer');
    await taper('pf-actuel', 'ancien-mot');
    await taper('pf-nouveau', 'nouveau-mot');
    await taper('pf-confirmation', 'nouveau-mot');
    await cliquer('Changer le mot de passe');
    http.expectOne((x) => x.method === 'PATCH').flush(compte());
    await stable();
    expect(el().querySelector('.preview-drawer__panel')).toBeNull();
    await cliquer('Changer');
    expect(el().querySelector<HTMLInputElement>('#pf-actuel')!.value).toBe('');
    expect(bouton('Changer le mot de passe').disabled).toBe(false);
  });

  it('lists the accesses in sentences and asks the administrators through the help discussion', async () => {
    await afficher(compte());
    await cliquer('Voir mes accès');
    expect(texte()).toContain('Voir les véhicules');
    await cliquer('Demander un accès');
    expect(TestBed.inject(HelpPanelService).question()).toEqual({ sujet: 'Mes accès' });
  });

  it('sends a full-access account to the administration, not to itself', async () => {
    await afficher(compte({ isFullAccess: true, roleLabel: 'Administrateur', equipes: [] }));
    expect(bouton('Demander une correction')).toBeUndefined();
    expect(el().querySelector('a[href="/admin/users"]')).not.toBeNull();
    expect(el().querySelector('#profil-role')!.textContent).toBe('Mon rôle');
    await cliquer('Voir mes accès');
    expect(texte()).toContain('donne accès à toute l’application');
  });
});
