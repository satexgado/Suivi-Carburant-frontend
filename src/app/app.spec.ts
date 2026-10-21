import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { App } from './app';
import { AppUpdateService } from './core/services/app-update.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // The real service needs the Angular service worker, which does not exist under test.
        {
          provide: AppUpdateService,
          useValue: {
            updateReady: signal(false),
            unrecoverable: signal(false),
            unrecoverableMessage: signal(''),
            activateUpdate: () => {},
            dismissUpdate: () => {},
            dismissUnrecoverable: () => {},
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('mounts the router outlet and carries the theme on its host element', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('router-outlet')).not.toBeNull();
    expect(host.getAttribute('data-theme')).toMatch(/^(light|dark)$/);
  });
});
