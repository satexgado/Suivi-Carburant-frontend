import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Parameterized detail routes render on-demand (`Server`) since their `:id`
 * values are data-driven and can't be enumerated at build time; everything
 * else keeps the default static prerender.
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'clients/:id', renderMode: RenderMode.Server },
  { path: 'clients/:id/edit', renderMode: RenderMode.Server },
  { path: 'vehicles/:id', renderMode: RenderMode.Server },
  { path: 'vehicles/:id/edit', renderMode: RenderMode.Server },
  { path: 'dossiers/:id', renderMode: RenderMode.Server },
  { path: 'dossiers/:id/edit', renderMode: RenderMode.Server },
  { path: 'admin/document-types/:id/edit', renderMode: RenderMode.Server },
  { path: 'admin/marques/:id/edit', renderMode: RenderMode.Server },
  { path: 'admin/modeles/:id/edit', renderMode: RenderMode.Server },
  { path: 'admin/process-templates/:id/edit', renderMode: RenderMode.Server },
  { path: 'admin/users/:id/edit', renderMode: RenderMode.Server },
  { path: 'admin/roles/:id/edit', renderMode: RenderMode.Server },
  { path: 'portal/:id', renderMode: RenderMode.Server },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
