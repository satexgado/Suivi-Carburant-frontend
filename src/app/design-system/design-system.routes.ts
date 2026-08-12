import { Routes } from '@angular/router';

export const DESIGN_SYSTEM_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./design-system-page/design-system-page.component').then((m) => m.DesignSystemPageComponent),
  },
  {
    path: 'scanner',
    loadComponent: () =>
      import('./scanner-demo-page/scanner-demo-page.component').then((m) => m.ScannerDemoPageComponent),
  },
];
