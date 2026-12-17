import { ApplicationConfig, LOCALE_ID, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TitleStrategy, provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { PageTitleStrategy } from './core/routing/page-title.strategy';
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { provideServiceWorker } from '@angular/service-worker';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';

// The UI is French: without this the `date` pipe printed English month names ("4 Aug",
// "29 Sep 2026") next to numeric dd/MM/yyyy dates (audit B-20).
registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: LOCALE_ID, useValue: 'fr' },
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    provideHttpClient(
      withInterceptors([authInterceptor, errorInterceptor]),
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' })
    ),
    // No `provideAnimations()`: nothing in the app uses @angular/animations (no trigger(), no [@x] binding); it was 61 kB of the main bundle.
    // App-shell/asset caching + the small dataGroups in ngsw-config.json (reference
    // data, help center). No-ops server-side (isPlatformBrowser-guarded internally)
    // and in dev builds.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ]
};
