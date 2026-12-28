import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationBellComponent } from '../../../core/layout/notification-bell/notification-bell.component';
import { NotificationListComponent } from './notification-list.component';

const file = (key: string) => ({ key, count: 2, plusAncienne: { id: 4, reference: 'DM-1', detail: null, depuis: '2026-12-10T00:00:00Z' }, ids: [4], ageJours: 1, enRetard: false });
const FILES = ['carburant_a_valider', 'anomalies_hautes', 'achats_a_valider', 'achats_a_estimer', 'achats_a_commander', 'articles_a_rattacher'].map(file);
const accepte = (id: string, objet: string) => ({
  id, data: { message: 'm', route: '/achats/mon-materiel' }, titre: `Awa a accepté « ${objet} »`, detail: null, module: 'achats',
  groupe: { cle: 'k', titre: 'Awa a accepté {n} articles', objet: `« ${objet} »` }, readAt: null, createdAt: new Date().toISOString(),
});

describe('notifications screens', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => vi.unstubAllGlobals());

  function repondre(f: ComponentFixture<unknown>, files = FILES, data: unknown[] = [accepte('1', 'Perceuse'), accepte('2', 'Échelle')], lastPage = 1): void {
    http.match((r) => r.url.endsWith('/unread-count')).forEach((r) => r.flush({ count: data.length, aFaire: files.length }));
    http.match((r) => r.url.endsWith('/accueil')).forEach((r) => r.flush({ pourVous: [], files, mesDemandes: { carburant: [], achats: [] }, enRetardApresJours: 7 }));
    http.match((r) => r.url.endsWith('/notifications')).forEach((r) => r.flush({ data, meta: { current_page: 1, last_page: lastPage, total: data.length } }));
    f.detectChanges();
  }
  const texte = (f: ComponentFixture<unknown>) => (f.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');
  const bouton = (f: ComponentFixture<unknown>, t: string) => [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent!.includes(t))!;

  it('shows what is to do first, five lines then the others, and unfolds a gathered line which marks it read', () => {
    const f = TestBed.createComponent(NotificationListComponent);
    f.detectChanges();
    repondre(f);
    expect(texte(f)).toContain('6 tâches à faire et 2 informations à lire.');
    expect(f.nativeElement.querySelectorAll('app-taches-list li').length).toBe(5);
    bouton(f, 'Voir la dernière').click();
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('app-taches-list li').length).toBe(6);
    expect(f.nativeElement.querySelector('app-taches-list a').getAttribute('href')).toBe('/accueil?faire=carburant_a_valider');

    bouton(f, 'Awa a accepté 2 articles').click();
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.nl__kid').length).toBe(2);
    expect(http.expectOne((r) => r.url.endsWith('/read-all')).request.body).toEqual({ ids: ['1', '2'] });
    expect(f.nativeElement.querySelector('.nl__item--nonlue')).toBeNull();
  });

  it('sends the filters and ignores the answer of a filter changed meanwhile', () => {
    const f = TestBed.createComponent(NotificationListComponent);
    f.detectChanges();
    const vieille = http.expectOne((r) => r.url.endsWith('/notifications'));
    bouton(f, 'Non lues').click();
    const nouvelle = http.expectOne((r) => r.url.endsWith('/notifications') && r.params.get('unread') === '1');
    nouvelle.flush({ data: [], meta: { current_page: 1, last_page: 1 } });
    vieille.flush({ data: [accepte('1', 'Perceuse')], meta: { current_page: 1, last_page: 1 } });
    f.detectChanges();
    expect(texte(f)).toContain('Aucune information non lue.');
  });

  it('says when nothing waits, and keeps the information when the tasks fail', () => {
    const f = TestBed.createComponent(NotificationListComponent);
    f.detectChanges();
    repondre(f, [], []);
    expect(texte(f)).toContain('Vous êtes à jour.');
    expect(texte(f)).toContain('Rien ne vous attend');

    const g = TestBed.createComponent(NotificationListComponent);
    g.detectChanges();
    http.expectOne((r) => r.url.endsWith('/accueil')).flush(null, { status: 500, statusText: 'x' });
    repondre(g);
    expect(texte(g)).toContain('Vos tâches n’ont pas pu être chargées');
    expect(texte(g)).toContain('Awa a accepté 2 articles');
  });

  it('bell: the number is what is to do, the panel shows three tasks, and a phone goes to the page', () => {
    const f = TestBed.createComponent(NotificationBellComponent);
    f.detectChanges();
    repondre(f);
    const cloche = f.nativeElement.querySelector('.notification-bell__trigger') as HTMLButtonElement;
    expect(f.nativeElement.querySelector('.notification-bell__badge').textContent).toBe('6');
    expect(cloche.getAttribute('aria-label')).toBe('Notifications (6 à faire, 2 non lues)');
    vi.stubGlobal('innerWidth', 1280);
    cloche.click();
    f.detectChanges();
    repondre(f);
    expect(f.nativeElement.querySelectorAll('app-taches-list li').length).toBe(3);
    expect(texte(f)).toContain('Voir les 3 autres');
    cloche.click();
    f.detectChanges();

    const nav = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    vi.stubGlobal('innerWidth', 390);
    cloche.click();
    f.detectChanges();
    expect(nav).toHaveBeenCalledWith('/notifications');
    expect(f.nativeElement.querySelector('.notification-bell__panel')).toBeNull();
  });
});
