import { inject } from '@angular/core';
import { RedirectCommand, Router, Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

// No permission gate here on purpose — open to any signed-in account. Each article keeps the permissions of the screen it is about
// (help-articles.ts): the pages only ever list, search and open the visible ones.
export const HELP_CENTER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./help-center.component').then((m) => m.HelpCenterComponent),
    canActivate: [
      permissionGuard,
      // The former address of a chapter (« En savoir plus » links, bookmarks).
      (route) => {
        const chapitre = route.queryParamMap.get('chapter');
        return chapitre ? new RedirectCommand(inject(Router).createUrlTree(['/aide', chapitre]), { replaceUrl: true }) : true;
      },
    ],
    data: { title: 'Centre d’aide' },
  },
  {
    path: ':id',
    loadComponent: () => import('./article/help-article.component').then((m) => m.HelpArticleComponent),
    canActivate: [permissionGuard],
    data: { title: 'Centre d’aide' },
  },
];
